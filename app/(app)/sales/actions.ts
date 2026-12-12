"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, mulPaisa, allocateProportionally, proratePaisa } from "@/lib/money";
import { parseDate, str, int, isNextRedirect } from "@/lib/helpers";
import { parseLines, type ParsedLine } from "@/lib/lines";
import { convertQty } from "@/lib/stock";
import { nextDocNo } from "@/lib/seq";
import { postMoney } from "@/lib/ledger";
import { consumeFifo, restoreStock, restoreIssuedStock } from "@/lib/stock";
import { payloadHash, priorReplay } from "@/lib/replay";
import { bookingAdvanceAvailable, refreshBookingStatus, reverseBookingAdvance } from "@/lib/booking-ledger";
import { synchronizeAccountPositions } from "@/lib/reconciliation";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

const SALE_CATEGORIES = ["CASH", "CREDIT", "OPEN_KHATA", "BOOKING", "MIXED"] as const;
function discountShares(lines: ParsedLine[], discountPaisa: number): number[] {
  const eligible = lines.map((line, index) => (!line.isService ? index : -1)).filter((index) => index >= 0);
  const use = eligible.length ? eligible : lines.map((_, index) => index);
  const shares = lines.map(() => 0);
  const parts = allocateProportionally(discountPaisa, use.map((index) => lines[index].amountPaisa));
  use.forEach((index, part) => { shares[index] = parts[part]; });
  return shares;
}

async function syncPendingBill(tx: Prisma.TransactionClient, sale: { id: number; billNo: string; category: string; duePaisa: number }) {
  const outstanding = Math.max(0, sale.duePaisa);
  const existing = await tx.pendingBill.findUnique({
    where: { sourceModule_sourceId: { sourceModule: "sales", sourceId: sale.id } },
  });
  if (outstanding <= 0) {
    if (existing) await tx.pendingBill.update({ where: { id: existing.id }, data: { amountPaisa: 0, status: "ARCHIVED" } });
    return;
  }
  if (existing) {
    await tx.pendingBill.update({
      where: { id: existing.id },
      data: { amountPaisa: outstanding, status: "PENDING", sourceBillNo: sale.billNo, transactionType: sale.category },
    });
    return;
  }
  const created = await tx.pendingBill.create({
    data: {
      entrySeq: 0,
      billKind: "SALE",
      sourceModule: "sales",
      sourceTable: "direct_sale",
      sourceId: sale.id,
      sourceBillNo: sale.billNo,
      transactionType: sale.category,
      amountPaisa: outstanding,
      status: "PENDING",
    },
  });
  // The immutable row id is the display sequence; it is unique even after voids.
  await tx.pendingBill.update({ where: { id: created.id }, data: { entrySeq: created.id } });
}

export async function createSale(fd: FormData) {
  let user;
  try {
    user = await writeUser("sales", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/sales/new", "error", (e as Error).message);
  }

  const category = str(fd, "category", "CASH");
  if (!SALE_CATEGORIES.includes(category as (typeof SALE_CATEGORIES)[number]))
    back("/sales/new", "error", "Choose a valid sale category.");

  let lines: ParsedLine[];
  try {
    lines = parseLines(fd.get("lines"));
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/sales/new", "error", (e as Error).message);
  }
  if (!lines.length) back("/sales/new", "error", "Add at least one item line.");

  let clientId = int(fd, "clientId") || null;
  const clientNameRaw = str(fd, "clientName");
  let clientName = clientNameRaw;
  if ((category === "CREDIT" || category === "BOOKING") && !clientId)
    back("/sales/new", "error", "A credit or booking sale must be on a registered client.");
  if (clientId) {
    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (!client) back("/sales/new", "error", "Client not found.");
    if (!client!.isActive) back("/sales/new", "error", "That client is suspended.");
    clientName = client!.name;
  }
  if (!clientId && !clientName) back("/sales/new", "error", "Enter a client name for this sale.");

  const date = parseDate(fd.get("date"));
  const freight = Math.max(0, toPaisa(str(fd, "freight")));
  const bookingId = int(fd, "bookingId") || null;
  if (category === "BOOKING" && !bookingId) back("/sales/new", "error", "Choose the booking being delivered.");
  if (bookingId && category !== "BOOKING") back("/sales/new", "error", "A booking can only be delivered with the Booking delivery category.");

  const serviceLines = lines.filter((line) => line.isService && line.serviceId);
  const catalogServices = await prisma.service.findMany({ where: { id: { in: serviceLines.map((line) => line.serviceId!) } } });
  const serviceById = new Map(catalogServices.map((service) => [service.id, service]));
  for (const line of serviceLines) {
    const service = serviceById.get(line.serviceId!);
    if (!service) back("/sales/new", "error", "A selected service no longer exists.");
    if (!service!.isActive) back("/sales/new", "error", `${service!.name} is suspended.`);
  }

  const stockLines = lines.filter((line) => !line.isService);
  const mats = await prisma.material.findMany({ where: { id: { in: stockLines.map((line) => line.materialId!) } } });
  const matById = new Map(mats.map((material) => [material.id, material]));
  for (const line of stockLines) {
    const material = matById.get(line.materialId!);
    if (!material) back("/sales/new", "error", "A selected material no longer exists.");
    if (!material!.isActive) back("/sales/new", "error", `${material!.name} is suspended.`);
  }

  let booking: (Prisma.BookingGetPayload<{ include: { items: true } }>) | null = null;
  if (bookingId) {
    booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { items: true } });
    if (!booking) back("/sales/new", "error", "Booking not found.");
    if (booking!.clientId !== clientId) back("/sales/new", "error", "The booking belongs to a different client.");
    if (!["OPEN", "PARTIAL"].includes(booking!.status)) back("/sales/new", "error", "That booking is not open for delivery.");
  }

  const requestedDiscount = Math.max(0, toPaisa(str(fd, "discount")));
  const directDiscount = booking ? 0 : Math.min(requestedDiscount, lines.reduce((sum, line) => sum + line.amountPaisa, 0));
  const directShares = discountShares(lines, directDiscount);
  const saleLines = lines.map((line, index) => {
    if (!booking) {
      return { ...line, amountPaisa: line.amountPaisa, discountPaisa: directShares[index], bookingItemId: null as number | null, bookingQtyMicro: 0, bookingUnit: "" };
    }
    if (line.isService) {
      const bookingItem = booking!.items.find((item) => item.isService && item.description === line.description);
      if (!bookingItem) back("/sales/new", "error", `${line.description} is not on this booking.`);
      const remaining = bookingItem!.qtyMicro - bookingItem!.allocatedMicro;
      if (line.qtyMicro > remaining) back("/sales/new", "error", `Only ${(remaining / 1e6).toFixed(6)} of ${line.description} remains on this booking.`);
      const gross = mulPaisa(bookingItem!.ratePaisa, line.qtyMicro);
      const before = proratePaisa(bookingItem!.discountPaisa, bookingItem!.allocatedMicro, bookingItem!.qtyMicro);
      const after = proratePaisa(bookingItem!.discountPaisa, bookingItem!.allocatedMicro + line.qtyMicro, bookingItem!.qtyMicro);
      return {
        ...line,
        ratePaisa: bookingItem!.ratePaisa,
        amountPaisa: gross,
        discountPaisa: after - before,
        bookingItemId: bookingItem!.id,
        bookingQtyMicro: line.qtyMicro,
        bookingUnit: "SERVICE",
      };
    }
    const material = matById.get(line.materialId!)!;
    const bookingItem = booking!.items.find((item) => !item.isService && item.materialId === material.id);
    if (!bookingItem) back("/sales/new", "error", `${material.name} is not on this booking.`);
    const qtyInBookingUnit = convertQty(line.qtyMicro, line.unit, bookingItem!.unit, material.kgPerBag);
    if (qtyInBookingUnit <= 0) back("/sales/new", "error", `${material.name} cannot be converted to the booked unit.`);
    const remaining = bookingItem!.qtyMicro - bookingItem!.allocatedMicro;
    if (qtyInBookingUnit > remaining)
      back("/sales/new", "error", `Only ${(remaining / 1e6).toFixed(6)} ${bookingItem!.unit} of ${material.name} remains on this booking.`);
    const gross = mulPaisa(bookingItem!.ratePaisa, qtyInBookingUnit);
    const before = proratePaisa(bookingItem!.discountPaisa, bookingItem!.allocatedMicro, bookingItem!.qtyMicro);
    const after = proratePaisa(bookingItem!.discountPaisa, bookingItem!.allocatedMicro + qtyInBookingUnit, bookingItem!.qtyMicro);
    return {
      ...line,
      ratePaisa: bookingItem!.ratePaisa,
      amountPaisa: gross,
      discountPaisa: after - before,
      bookingItemId: bookingItem!.id,
      bookingQtyMicro: qtyInBookingUnit,
      bookingUnit: bookingItem!.unit,
    };
  });

  const subtotal = saleLines.reduce((sum, line) => sum + line.amountPaisa, 0);
  const discount = saleLines.reduce((sum, line) => sum + line.discountPaisa, 0);
  const total = subtotal - discount + freight;
  const advanceApplied = booking ? Math.min(total, bookingAdvanceAvailable(booking)) : 0;
  let paidNow = Math.max(0, toPaisa(str(fd, "paidNow")));
  if (category === "CASH" && fd.get("paidNow") === null) paidNow = total;
  if (category === "CREDIT") paidNow = 0;
  if (paidNow > total - advanceApplied) back("/sales/new", "error", "Paid now cannot be more than the bill total after the booking advance.");
  const due = total - paidNow - advanceApplied;
  const accountId = int(fd, "accountId") || null;
  if (paidNow > 0 && !accountId) back("/sales/new", "error", "Pick the account receiving the payment.");

  if (due > 0 && !clientId) {
    const existing = await prisma.client.findFirst({ where: { name: clientName, isActive: true } });
    if (existing) clientId = existing.id;
  }

  const hash = payloadHash(fd);
  const allowNegative = (await prisma.settings.findUnique({ where: { id: 1 } }))?.allowNegativeStock ?? false;
  let saleId = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "sale", hash);
      if (replay) back(`/sales/${replay.resultId}`, "ok", "Duplicate submission ignored; the original sale is already posted.");
      let financialClientId = clientId;
      if (due > 0 && !financialClientId) {
        const materialized = await tx.client.create({
          data: { name: clientName, phone: str(fd, "clientPhone"), isOpenKhata: true, createdBy: user.username },
        });
        financialClientId = materialized.id;
      }

      const billNo = await nextDocNo(tx, "SALE", date);
      const sale = await tx.directSale.create({
        data: {
          billNo,
          date,
          category,
          clientId: financialClientId,
          clientName,
          clientPhone: str(fd, "clientPhone"),
          subtotalPaisa: subtotal,
          discountPaisa: discount,
          freightPaisa: freight,
          totalPaisa: total,
          paidNowPaisa: paidNow,
          advanceAppliedPaisa: advanceApplied,
          duePaisa: due,
          deliveryPersonId: int(fd, "deliveryPersonId") || null,
          bookingId,
          vehicleNo: str(fd, "vehicleNo"),
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });
      saleId = sale.id;
      if (advanceApplied > 0 && booking) {
        await tx.bookingAdvanceAllocation.create({
          data: {
            bookingId: booking.id,
            saleId: sale.id,
            amountPaisa: advanceApplied,
            date,
            createdBy: user.username,
          },
        });
      }

      let cost = 0;
      for (const line of saleLines) {
        const item = await tx.directSaleItem.create({
          data: {
            saleId: sale.id,
            materialId: line.materialId ?? 0,
            qtyMicro: line.qtyMicro,
            unit: line.isService ? "SERVICE" : line.unit,
            ratePaisa: line.ratePaisa,
            amountPaisa: line.amountPaisa,
            discountPaisa: line.discountPaisa,
            costPaisa: 0,
            costKnown: true,
            description: line.description || serviceById.get(line.serviceId!)?.name || "",
            serviceId: line.serviceId,
            bookingItemId: line.bookingItemId,
          },
        });

        let lineCost = 0;
        let lineCostKnown = true;
        if (!line.isService) {
          const material = matById.get(line.materialId!)!;
          const result = await consumeFifo(tx, {
            materialId: material.id,
            qtyMicro: line.qtyMicro,
            unit: line.unit,
            kgPerBag: material.kgPerBag,
            date,
            kind: "SALE",
            sourceType: "SALE",
            sourceId: sale.id,
            sourceItemId: item.id,
            allowShortfall: allowNegative,
            materialName: material.name,
          });
          lineCost = result.costPaisa;
          lineCostKnown = result.costKnown;
          cost += lineCost;
          await tx.directSaleItem.update({ where: { id: item.id }, data: { costPaisa: lineCost, costKnown: lineCostKnown } });
        }

        if (line.bookingItemId && booking) {
          const bookingItem = booking.items.find((item) => item.id === line.bookingItemId)!;
          await tx.bookingAllocation.create({
            data: {
              bookingId: booking.id,
              bookingItemId: bookingItem.id,
              saleId: sale.id,
              materialId: line.materialId ?? 0,
              qtyMicro: line.bookingQtyMicro,
              unit: bookingItem.unit,
              revenuePaisa: line.amountPaisa - line.discountPaisa,
              costPaisa: lineCost,
            },
          });
          await tx.bookingItem.update({
            where: { id: bookingItem.id },
            data: { allocatedMicro: { increment: line.bookingQtyMicro } },
          });
        }
      }

      await tx.directSale.update({ where: { id: sale.id }, data: { costPaisa: cost } });
      if (paidNow > 0 && accountId) {
        await postMoney(tx, {
          accountId,
          date,
          amountPaisa: paidNow,
          direction: "IN",
          partyType: financialClientId ? "CLIENT" : "OTHER",
          partyId: financialClientId,
          sourceType: "SALE",
          sourceId: sale.id,
          reference: billNo,
          notes: category === "MIXED" ? "Part payment on a mixed bill" : "Sale receipt",
          createdBy: user.username,
        });
      }
      if (bookingId) await refreshBookingStatus(tx, bookingId);

      const deliveryPersonId = int(fd, "deliveryPersonId") || null;
      if (deliveryPersonId && freight > 0) {
        await tx.saleDeliveryPerson.create({ data: { saleId: sale.id, deliveryPersonId, freightPaisa: freight } });
      }
      await syncPendingBill(tx, sale);
      const draftId = int(fd, "draftId");
      if (draftId) await tx.directSaleDraft.deleteMany({ where: { id: draftId, createdBy: user.username } });
      await tx.requestReplay.create({
        data: { username: user.username, scope: "sale", payloadHash: hash, resultType: "DirectSale", resultId: sale.id, response: JSON.stringify({ billNo }) },
      });
      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "sales",
          action: "CREATE",
          entityType: "DirectSale",
          entityId: sale.id,
          detail: JSON.stringify({ billNo, category, total, paidNow, advanceApplied, due, cost }),
        },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/sales/new", "error", (e as Error).message);
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  back(`/sales/${saleId}`, "ok", "Sale posted.");
}


/** Void a sale: restores the exact original lots and reverses money once. */
export async function voidSale(fd: FormData) {
  let user;
  try {
    user = await writeUser("sales", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/sales", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const sale = await prisma.directSale.findUnique({ where: { id }, include: { items: true } });
  if (!sale) back("/sales", "error", "Sale not found.");
  if (sale!.isVoid) back(`/sales/${id}`, "error", "That sale is already void.");
  if (await prisma.materialReturn.count({ where: { isVoid: false, OR: [{ saleId: id }, { items: { some: { saleId: id } } }] } }))
    back(`/sales/${id}`, "error", "An active return exists against this bill. Void the return first; there is not yet a safe return-reversal workflow.");

  try {
    await prisma.$transaction(async (tx) => {
      for (const item of sale!.items) {
        if (item.unit === "SERVICE" || !item.materialId) continue;
        const material = await tx.material.findUnique({ where: { id: item.materialId } });
        const restored = await restoreIssuedStock(tx, {
          materialId: item.materialId,
          qtyMicro: item.qtyMicro,
          unit: item.unit,
          kgPerBag: material?.kgPerBag ?? 0,
          date: new Date(),
          kind: "VOID_RESTORE",
          sourceType: "SALE_VOID",
          lookupSourceType: "SALE",
          sourceId: id,
          sourceItemId: item.id,
          notes: `Void of ${sale!.billNo}`,
        });
        if (!restored) {
          await restoreStock(tx, {
            materialId: item.materialId,
            qtyMicro: item.qtyMicro,
            unit: item.unit,
            costPaisa: item.costPaisa,
            costKnown: item.costKnown,
            date: new Date(),
            kind: "VOID_RESTORE",
            sourceType: "SALE_VOID",
            sourceId: id,
            sourceItemId: item.id,
            notes: `Legacy lot fallback for void of ${sale!.billNo}`,
          });
        }
      }
      const posts = await tx.accountTransaction.findMany({ where: { sourceType: "SALE", sourceId: id, isVoid: false } });
      for (const post of posts) {
        await tx.accountTransaction.update({ where: { id: post.id }, data: { isVoid: true, voidedAt: new Date() } });
        await synchronizeAccountPositions(tx, post.accountId, post.date);
      }
      await tx.directSale.update({ where: { id }, data: { isVoid: true, voidedAt: new Date() } });
      if (sale!.bookingId) {
        // Returned bookings release part of the advance to the customer's booking
        // balance. Refund that released value as well as any new cash receipt;
        // otherwise the customer receives both credit and an unreversed advance.
        const releasedAdvance = await reverseBookingAdvance(tx, id, sale!.advanceAppliedPaisa);
        const refund = sale!.paidNowPaisa + releasedAdvance;
        let refundAccount = posts.find((post) => post.accountId)?.accountId;
        if (refund > 0 && !refundAccount) {
          const fallback = await tx.account.findFirst({ where: { isActive: true, role: "OPERATING", kind: "CASH" }, orderBy: { id: "asc" } });
          refundAccount = fallback?.id;
        }
        if (refund > 0) {
          if (!refundAccount) throw new Error("No active cash account is available to refund this booking sale.");
          await postMoney(tx, {
            accountId: refundAccount,
            date: new Date(),
            amountPaisa: refund,
            direction: "OUT",
            partyType: sale!.clientId ? "CLIENT" : "OTHER",
            partyId: sale!.clientId,
            sourceType: "SALE_VOID_REFUND",
            sourceId: id,
            reference: sale!.billNo,
            notes: "Refund of cash and released booking advance on void",
            createdBy: user.username,
          });
        }
        const allocations = await tx.bookingAllocation.findMany({ where: { saleId: id } });
        for (const allocation of allocations) {
          await tx.bookingItem.update({
            where: { id: allocation.bookingItemId },
            data: { allocatedMicro: { decrement: allocation.qtyMicro } },
          });
          await tx.bookingAllocation.delete({ where: { id: allocation.id } });
        }
        await refreshBookingStatus(tx, sale!.bookingId);
      }
      await tx.pendingBill.updateMany({ where: { sourceId: id, sourceModule: "sales" }, data: { status: "ARCHIVED" } });
      await tx.auditLog.create({
        data: { username: user.username, module: "sales", action: "VOID", entityType: "DirectSale", entityId: id, detail: JSON.stringify({ billNo: sale!.billNo, total: sale!.totalPaisa }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back(`/sales/${id}`, "error", (e as Error).message);
  }
  revalidatePath("/sales");
  revalidatePath("/stock");
  if (sale!.bookingId) revalidatePath(`/bookings/${sale!.bookingId}`);
  back(`/sales/${id}`, "ok", "Sale voided; original stock lots, money and booking effects reversed.");
}

/** Take an additional payment against a credit bill. */
export async function receiveOnSale(fd: FormData) {
  let user;
  try {
    user = await writeUser("payments", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/sales", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  const sale = await prisma.directSale.findUnique({ where: { id } });
  if (!sale) back("/sales", "error", "Sale not found.");
  if (sale!.isVoid) back(`/sales/${id}`, "error", "That bill is void.");
  if (amount <= 0) back(`/sales/${id}`, "error", "Enter an amount greater than zero.");
  if (amount > sale!.duePaisa) back(`/sales/${id}`, "error", `Only ${(sale!.duePaisa / 100).toFixed(2)} is outstanding on this bill.`);
  if (!accountId) back(`/sales/${id}`, "error", "Pick the receiving account.");

  const hash = payloadHash(fd);
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "sale_receipt", hash);
      if (replay) back(`/sales/${replay.resultId}`, "ok", "Duplicate submission ignored; the original sale receipt is already posted.");
      await postMoney(tx, {
        accountId,
        date: parseDate(fd.get("date")),
        amountPaisa: amount,
        direction: "IN",
        partyType: sale!.clientId ? "CLIENT" : "OTHER",
        partyId: sale!.clientId,
        sourceType: "SALE",
        sourceId: id,
        reference: sale!.billNo,
        notes: str(fd, "notes") || "Payment against bill",
        createdBy: user.username,
      });
      const updated = await tx.directSale.update({
        where: { id },
        data: { paidNowPaisa: { increment: amount }, duePaisa: { decrement: amount } },
      });
      await syncPendingBill(tx, updated);
      await tx.requestReplay.create({
        data: { username: user.username, scope: "sale_receipt", payloadHash: hash, resultType: "DirectSale", resultId: id, response: JSON.stringify({ amount }) },
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "payments", action: "RECEIPT", entityType: "DirectSale", entityId: id, detail: JSON.stringify({ amount }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back(`/sales/${id}`, "error", (e as Error).message);
  }
  revalidatePath(`/sales/${id}`);
  back(`/sales/${id}`, "ok", "Payment received.");
}

export async function saveDraft(fd: FormData) {
  let user;
  try {
    user = await writeUser("sales", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/sales/new", "error", (e as Error).message);
  }
  const key = str(fd, "draftKey") || `draft-${Date.now()}`;
  const payload = JSON.stringify(
    [...fd.entries()]
      .filter(([name, value]) => !name.startsWith("$ACTION") && name !== "_csrf" && name !== "intent" && typeof value === "string")
      .sort(([a], [b]) => String(a).localeCompare(String(b))),
  );
  const draft = await prisma.directSaleDraft.upsert({
    where: { createdBy_key: { createdBy: user.username, key } },
    create: { key, payload, createdBy: user.username },
    update: { payload },
  });
  back(`/sales/new?draft=${draft.id}`, "ok", "Draft saved.");
}

export async function deleteDraft(fd: FormData) {
  let user;
  try { user = await writeUser("sales", fd); } catch (e) { if (isNextRedirect(e)) throw e; back("/sales", "error", (e as Error).message); }
  await prisma.directSaleDraft.deleteMany({ where: { id: int(fd, "id"), createdBy: user.username } });
  revalidatePath("/sales");
  back("/sales", "ok", "Draft discarded.");
}
