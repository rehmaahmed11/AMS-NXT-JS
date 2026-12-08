"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { parseDate, str, int } from "@/lib/helpers";
import { parseLines } from "@/lib/lines";
import { nextDocNo } from "@/lib/seq";
import { postMoney } from "@/lib/ledger";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

/**
 * Create a booking.
 *
 * A booking reserves a promise, not a sale:
 *  - the advance is cash received and a client liability — never revenue
 *  - no stock leaves the store
 *  - revenue is recognised only when an actual sale delivers the goods
 */
export async function createBooking(fd: FormData) {
  let user;
  try {
    user = await writeUser("bookings");
  } catch (e) {
    back("/bookings/new", "error", (e as Error).message);
  }

  const clientId = int(fd, "clientId");
  if (!clientId) back("/bookings/new", "error", "A booking must be on a registered client.");
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) back("/bookings/new", "error", "Client not found.");
  if (!client!.isActive) back("/bookings/new", "error", "That client is suspended.");

  let lines;
  try {
    lines = parseLines(fd.get("lines"));
  } catch (e) {
    back("/bookings/new", "error", (e as Error).message);
  }
  const stockLines = lines.filter((l) => !l.isService);
  if (!stockLines.length) back("/bookings/new", "error", "Add at least one material to book.");

  const date = parseDate(fd.get("date"));
  const subtotal = lines.reduce((a, l) => a + l.amountPaisa, 0);
  const discount = Math.min(toPaisa(str(fd, "discount")), subtotal);
  const total = subtotal - discount;
  const advance = Math.min(toPaisa(str(fd, "advance")), total);
  const accountId = int(fd, "accountId") || null;

  if (advance > 0 && !accountId) back("/bookings/new", "error", "Pick the account receiving the advance.");

  let bookingId = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const bookingNo = await nextDocNo(tx, "BOOK", date);
      const b = await tx.booking.create({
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
      bookingId = b.id;

      const mats = await tx.material.findMany({ where: { id: { in: stockLines.map((l) => l.materialId!) } } });
      const matById = new Map(mats.map((m) => [m.id, m]));

      for (const l of lines) {
        if (!l.materialId) continue;
        const m = matById.get(l.materialId);
        if (!m) back("/bookings/new", "error", "A selected material no longer exists.");
        await tx.bookingItem.create({
          data: {
            bookingId: b.id,
            materialId: m!.id,
            qtyMicro: l.qtyMicro,
            unit: l.unit || m!.unit,
            ratePaisa: l.ratePaisa,
            amountPaisa: l.amountPaisa,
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
          sourceId: b.id,
          reference: bookingNo,
          notes: "Booking advance — a liability, not revenue",
          createdBy: user.username,
        });
      }

      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "bookings",
          action: "CREATE",
          entityType: "Booking",
          entityId: b.id,
          detail: JSON.stringify({ bookingNo, total, advance }),
        },
      });
    });
  } catch (e) {
    back("/bookings/new", "error", (e as Error).message);
  }

  revalidatePath("/bookings");
  back(`/bookings/${bookingId}`, "ok", "Booking created. No stock has moved and no revenue is recognised.");
}

/** Cancel a booking and refund the unearned advance. */
export async function cancelBooking(fd: FormData) {
  let user;
  try {
    user = await writeUser("bookings");
  } catch (e) {
    back("/bookings", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const accountId = int(fd, "accountId") || null;
  const b = await prisma.booking.findUnique({ where: { id }, include: { allocations: true } });
  if (!b) back("/bookings", "error", "Booking not found.");
  if (b!.status === "CANCELLED") back(`/bookings/${id}`, "error", "Already cancelled.");
  if (b!.allocations.length) back(`/bookings/${id}`, "error", "Goods were already delivered against this booking. Revert those sales first.");
  if (b!.advancePaisa > 0 && !accountId) back(`/bookings/${id}`, "error", "Pick the account to refund the advance from.");

  try {
    await prisma.$transaction(async (tx) => {
      if (b!.advancePaisa > 0 && accountId) {
        await postMoney(tx, {
          accountId,
          date: new Date(),
          amountPaisa: b!.advancePaisa,
          direction: "OUT",
          partyType: "CLIENT",
          partyId: b!.clientId,
          sourceType: "BOOKING_REFUND",
          sourceId: id,
          reference: b!.bookingNo,
          notes: "Booking cancelled — advance refunded",
          createdBy: user.username,
        });
      }
      await tx.booking.update({ where: { id }, data: { status: "CANCELLED" } });
      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "bookings",
          action: "CANCEL",
          entityType: "Booking",
          entityId: id,
          detail: JSON.stringify({ refunded: b!.advancePaisa }),
        },
      });
    });
  } catch (e) {
    back(`/bookings/${id}`, "error", (e as Error).message);
  }
  revalidatePath("/bookings");
  back(`/bookings/${id}`, "ok", "Booking cancelled and advance refunded.");
}
