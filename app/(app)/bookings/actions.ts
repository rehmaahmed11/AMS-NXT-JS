"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, allocateProportionally } from "@/lib/money";
import { parseDate, str, int, isNextRedirect } from "@/lib/helpers";
import { parseLines, type ParsedLine } from "@/lib/lines";
import { nextDocNo } from "@/lib/seq";
import { postMoney } from "@/lib/ledger";
import { payloadHash, priorReplay } from "@/lib/replay";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}


function discountShares(lines: ParsedLine[], discountPaisa: number): number[] {
  const eligible = lines.map((line, index) => (!line.isService ? index : -1)).filter((index) => index >= 0);
  const use = eligible.length ? eligible : lines.map((_, index) => index);
  const shares = lines.map(() => 0);
  const parts = allocateProportionally(discountPaisa, use.map((index) => lines[index].amountPaisa));
  use.forEach((index, part) => { shares[index] = parts[part]; });
  return shares;
}

/** A booking records a promise and an optional advance; it never moves stock or earns revenue. */
export async function createBooking(fd: FormData) {
  let user;
  try {
    user = await writeUser("bookings", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/bookings/new", "error", (e as Error).message);
  }

  const clientId = int(fd, "clientId");
  if (!clientId) back("/bookings/new", "error", "A booking must be on a registered client.");
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) back("/bookings/new", "error", "Client not found.");
  if (!client!.isActive) back("/bookings/new", "error", "That client is suspended.");

  let lines: ParsedLine[];
  try {
    lines = parseLines(fd.get("lines"));
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/bookings/new", "error", (e as Error).message);
  }
  if (!lines.length) back("/bookings/new", "error", "Add at least one material or service line.");

  const serviceLines = lines.filter((line) => line.isService && line.serviceId);
  const catalogServices = await prisma.service.findMany({ where: { id: { in: serviceLines.map((line) => line.serviceId!) } } });
  const serviceById = new Map(catalogServices.map((service) => [service.id, service]));
  for (const line of serviceLines) {
    const service = serviceById.get(line.serviceId!);
    if (!service) back("/bookings/new", "error", "A selected service no longer exists.");
    if (!service!.isActive) back("/bookings/new", "error", `${service!.name} is suspended.`);
  }

  const stockLines = lines.filter((line) => !line.isService);
  const materials = await prisma.material.findMany({ where: { id: { in: stockLines.map((line) => line.materialId!) } } });
  const byId = new Map(materials.map((material) => [material.id, material]));
  for (const line of stockLines) {
    const material = byId.get(line.materialId!);
    if (!material) back("/bookings/new", "error", "A selected material no longer exists.");
    if (!material!.isActive) back("/bookings/new", "error", `${material!.name} is suspended.`);
  }

  const date = parseDate(fd.get("date"));
  const subtotal = lines.reduce((sum, line) => sum + line.amountPaisa, 0);
  const discount = Math.min(Math.max(0, toPaisa(str(fd, "discount"))), subtotal);
  const shares = discountShares(lines, discount);
  const total = subtotal - discount;
  const advance = Math.min(Math.max(0, toPaisa(str(fd, "advance"))), total);
  const accountId = int(fd, "accountId") || null;
  if (advance > 0 && !accountId) back("/bookings/new", "error", "Pick the account receiving the advance.");

  const hash = payloadHash(fd);
  let bookingId = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "booking", hash);
      if (replay) back(`/bookings`, "ok", "Duplicate submission ignored; the original booking is already posted.");
      const bookingNo = await nextDocNo(tx, "BOOK", date);
      const booking = await tx.booking.create({
        data: {
          bookingNo,
          date,
          clientId,
          subtotalPaisa: subtotal,
          discountPaisa: discount,
          totalPaisa: total,
          advancePaisa: advance,
          status: "OPEN",
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });
      bookingId = booking.id;

      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        const material = line.materialId ? byId.get(line.materialId) : null;
        await tx.bookingItem.create({
          data: {
            bookingId: booking.id,
            materialId: line.materialId ?? 0,
            qtyMicro: line.qtyMicro,
            unit: line.isService ? "SERVICE" : line.unit || material!.unit,
            ratePaisa: line.ratePaisa,
            amountPaisa: line.amountPaisa,
            discountPaisa: shares[index],
            description: line.description || serviceById.get(line.serviceId!)?.name || "",
            isService: line.isService,
          },
        });
      }

      if (advance > 0 && accountId) {
        await postMoney(tx, {
          accountId,
          date,
          amountPaisa: advance,
          direction: "IN",
          partyType: "CLIENT",
          partyId: clientId,
          sourceType: "BOOKING",
          sourceId: booking.id,
          reference: bookingNo,
          notes: "Booking advance — a liability, not revenue",
          createdBy: user.username,
        });
      }
      await tx.requestReplay.create({
        data: { username: user.username, scope: "booking", payloadHash: hash, resultType: "Booking", resultId: booking.id, response: JSON.stringify({ bookingNo }) },
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "bookings", action: "CREATE", entityType: "Booking", entityId: booking.id, detail: JSON.stringify({ bookingNo, total, advance }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/bookings/new", "error", (e as Error).message);
  }
  revalidatePath("/bookings");
  back(`/bookings/${bookingId}`, "ok", "Booking created. No stock has moved and no revenue is recognised.");
}

/** Cancel an undelivered booking and refund its unearned advance once. */
export async function cancelBooking(fd: FormData) {
  let user;
  try {
    user = await writeUser("bookings", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/bookings", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const accountId = int(fd, "accountId") || null;
  const booking = await prisma.booking.findUnique({ where: { id }, include: { allocations: true } });
  if (!booking) back("/bookings", "error", "Booking not found.");
  if (booking!.status === "CANCELLED") back(`/bookings/${id}`, "error", "Already cancelled.");
  if (booking!.allocations.length) back(`/bookings/${id}`, "error", "Goods were already delivered against this booking. Revert those sales first.");
  if (booking!.advancePaisa > 0 && !accountId) back(`/bookings/${id}`, "error", "Pick the account to refund the advance from.");

  try {
    await prisma.$transaction(async (tx) => {
      if (booking!.advancePaisa > 0 && accountId) {
        await postMoney(tx, {
          accountId,
          date: new Date(),
          amountPaisa: booking!.advancePaisa,
          direction: "OUT",
          partyType: "CLIENT",
          partyId: booking!.clientId,
          sourceType: "BOOKING_REFUND",
          sourceId: id,
          reference: booking!.bookingNo,
          notes: "Booking cancelled — advance refunded",
          createdBy: user.username,
        });
      }
      await tx.booking.update({ where: { id }, data: { status: "CANCELLED" } });
      await tx.auditLog.create({
        data: { username: user.username, module: "bookings", action: "CANCEL", entityType: "Booking", entityId: id, detail: JSON.stringify({ refunded: booking!.advancePaisa }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back(`/bookings/${id}`, "error", (e as Error).message);
  }
  revalidatePath("/bookings");
  back(`/bookings/${id}`, "ok", "Booking cancelled and advance refunded.");
}
