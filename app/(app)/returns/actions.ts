"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, proratePaisa } from "@/lib/money";
import { parseDate, str, int, isNextRedirect } from "@/lib/helpers";
import { parseLines, type ParsedLine } from "@/lib/lines";
import { convertQty } from "@/lib/stock";
import { nextDocNo } from "@/lib/seq";
import { postMoney } from "@/lib/ledger";
import { payloadHash, priorReplay } from "@/lib/replay";
import { refreshBookingStatus, restoreBookingSupply, reverseBookingAdvance } from "@/lib/booking-ledger";
import { restoreIssuedStock } from "@/lib/stock";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}


type SaleItem = Prisma.DirectSaleItemGetPayload<object>;
type SourceChoice = { saleId: number; item: SaleItem };

async function returnedQtyByItem(tx: Prisma.TransactionClient, itemIds: number[]): Promise<Map<number, number>> {
  const rows = await tx.materialReturnItem.findMany({
    where: { originalSaleItemId: { in: itemIds } },
    select: { originalSaleItemId: true, qtyMicro: true, returnId: true },
  });
  if (!rows.length) return new Map();
  const active = await tx.materialReturn.findMany({ where: { id: { in: rows.map((row) => row.returnId) }, isVoid: false }, select: { id: true } });
  const activeIds = new Set(active.map((row) => row.id));
  const result = new Map<number, number>();
  for (const row of rows) {
    if (!row.originalSaleItemId || !activeIds.has(row.returnId)) continue;
    result.set(row.originalSaleItemId, (result.get(row.originalSaleItemId) ?? 0) + row.qtyMicro);
  }
  return result;
}

async function sourceChoices(
  tx: Prisma.TransactionClient,
  materialId: number,
  clientId: number | null,
  qtyMicro: number,
  unit: string
): Promise<SourceChoice[]> {
  const material = await tx.material.findUnique({ where: { id: materialId } });
  if (!material) return [];
  const issues = await tx.stockIssueAllocation.findMany({
    where: { sourceType: "SALE", materialId },
    select: { sourceId: true },
    distinct: ["sourceId"],
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  if (!issues.length) return [];
  const sales = await tx.directSale.findMany({
    where: { id: { in: issues.map((issue) => issue.sourceId) }, isVoid: false, ...(clientId ? { clientId } : {}) },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  const saleItems = sales.length
    ? await tx.directSaleItem.findMany({ where: { saleId: { in: sales.map((sale) => sale.id) } } })
    : [];
  const itemsBySale = new Map<number, typeof saleItems>();
  for (const item of saleItems) {
    const bucket = itemsBySale.get(item.saleId) ?? [];
    bucket.push(item);
    itemsBySale.set(item.saleId, bucket);
  }
  const itemIds = saleItems.map((item) => item.id);
  const alreadyReturned = await returnedQtyByItem(tx, itemIds);
  const choices: SourceChoice[] = [];
  for (const sale of sales) {
    for (const item of (itemsBySale.get(sale.id) ?? []).filter((line) => line.materialId === materialId)) {
      const remaining = item.qtyMicro - (alreadyReturned.get(item.id) ?? 0);
      if (remaining <= 0) continue;
      if (convertQty(qtyMicro, unit, item.unit, material.kgPerBag) > 0) choices.push({ saleId: sale.id, item });
    }
  }
  return choices;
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

export async function createReturn(fd: FormData) {
  let user;
  try {
    user = await writeUser("returns", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/returns/new", "error", (e as Error).message);
  }

  let clientId = int(fd, "clientId") || null;
  let selectedSaleId = int(fd, "saleId") || null;
  let lines: ParsedLine[];
  try {
    lines = parseLines(fd.get("lines"));
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/returns/new", "error", (e as Error).message);
  }
  if (!lines.length) back("/returns/new", "error", "Add at least one returned item.");

  if (selectedSaleId) {
    const sale = await prisma.directSale.findUnique({ where: { id: selectedSaleId } });
    if (!sale) back("/returns/new", "error", "The selected bill no longer exists.");
    if (sale!.isVoid) back("/returns/new", "error", "A void bill cannot be returned against.");
    if (clientId && sale!.clientId !== clientId) back("/returns/new", "error", "The selected client does not match the source bill.");
    clientId = sale!.clientId;
  }

  const date = parseDate(fd.get("date"));
  const requestedRefund = Math.max(0, toPaisa(str(fd, "refund")));
  const accountId = int(fd, "accountId") || null;
  if (requestedRefund > 0 && !accountId) back("/returns/new", "error", "Pick the account to refund from.");

  const hash = payloadHash(fd);
  let returnId = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "return", hash);
      if (replay) back(`/returns?open=${replay.resultId}`, "ok", "Duplicate submission ignored; the original return is already posted.");
      type PlannedLine = {
        line: ParsedLine;
        source: SourceChoice;
        qtyInOriginalUnit: number;
        creditPaisa: number;
        discountPaisa: number;
        costPaisa: number;
        costKnown: boolean;
        restoredQtyMicro: number;
        restoredUnit: string;
        requestedQtyMicro: number;
        requestedUnit: string;
      };
      const planned: PlannedLine[] = [];
      const sourceSaleIds = new Set<number>();
      const bookingIds = new Set<number>();

      for (const line of lines) {
        if (line.isService) {
          if (!selectedSaleId) throw new Error("Select the original bill for a service return; services cannot be inferred from stock history.");
          const serviceLines = await tx.directSaleItem.findMany({ where: { saleId: selectedSaleId, unit: "SERVICE" } });
          const alreadyReturned = await returnedQtyByItem(tx, serviceLines.map((item) => item.id));
          const original = serviceLines.find((item) => {
            const matches = line.serviceId ? item.serviceId === line.serviceId : item.description === line.description;
            return matches && item.qtyMicro - (alreadyReturned.get(item.id) ?? 0) >= line.qtyMicro;
          });
          if (!original) throw new Error(`No remaining supply of ${line.description || "that service"} was found on the selected bill.`);
          const credit = proratePaisa(original.amountPaisa - original.discountPaisa, line.qtyMicro, original.qtyMicro);
          planned.push({
            line,
            source: { saleId: selectedSaleId, item: original },
            qtyInOriginalUnit: line.qtyMicro,
            creditPaisa: credit,
            discountPaisa: proratePaisa(original.discountPaisa, line.qtyMicro, original.qtyMicro),
            costPaisa: 0,
            costKnown: true,
            restoredQtyMicro: 0,
            restoredUnit: "SERVICE",
            requestedQtyMicro: line.qtyMicro,
            requestedUnit: line.unit,
          });
          sourceSaleIds.add(selectedSaleId);
          continue;
        }

        const material = await tx.material.findUnique({ where: { id: line.materialId! } });
        if (!material) throw new Error("A returned material no longer exists.");
        if (!material.isActive) throw new Error(`${material.name} is suspended.`);
        const candidates = await sourceChoices(tx, material.id, clientId, line.qtyMicro, line.unit);
        const choice = candidates.find((candidate) => !selectedSaleId || candidate.saleId === selectedSaleId);
        if (!choice) throw new Error(`No unreturned supply of ${material.name} was found${selectedSaleId ? " on that bill" : ""}. Select its original bill.`);
        const original = choice.item;
        const qty = convertQty(line.qtyMicro, line.unit, original.unit, material.kgPerBag);
        if (qty <= 0) throw new Error(`${material.name} cannot be converted to the original bill unit.`);

        const restored = await restoreIssuedStock(tx, {
          materialId: material.id,
          qtyMicro: line.qtyMicro,
          unit: line.unit,
          kgPerBag: material.kgPerBag,
          date,
          kind: "RETURN",
          sourceType: "RETURN",
          lookupSourceType: "SALE",
          sourceId: choice.saleId,
          sourceItemId: original.id,
          notes: "Customer return",
        });
        if (!restored) throw new Error(`No immutable lot history is available for ${material.name}; the return was blocked rather than inventing a cost layer.`);

        planned.push({
          line,
          source: choice,
          qtyInOriginalUnit: qty,
          creditPaisa: proratePaisa(original.amountPaisa - original.discountPaisa, qty, original.qtyMicro),
          discountPaisa: proratePaisa(original.discountPaisa, qty, original.qtyMicro),
          costPaisa: restored.costPaisa,
          costKnown: restored.costKnown,
          restoredQtyMicro: restored.qtyMicro,
          restoredUnit: restored.unit,
          requestedQtyMicro: line.qtyMicro,
          requestedUnit: line.unit,
        });
        sourceSaleIds.add(choice.saleId);
      }

      const total = planned.reduce((sum, line) => sum + line.creditPaisa, 0);
      if (requestedRefund > total) throw new Error(`The refund cannot exceed the return credit of ${(total / 100).toFixed(2)}.`);

      // A refund is limited to cash still held on the source bills plus advance
      // still applied to them. Prior refunds reduce both; credit-only returns do not.
      const sourceCredits = new Map<number, number>();
      for (const line of planned) sourceCredits.set(line.source.saleId, (sourceCredits.get(line.source.saleId) ?? 0) + line.creditPaisa);
      const refundLimits = new Map<number, number>();
      for (const [saleId, credit] of sourceCredits) {
        const sale = await tx.directSale.findUnique({ where: { id: saleId } });
        if (!sale || sale.isVoid) throw new Error("A source sale became void while posting this return.");
        const advance = await tx.bookingAdvanceAllocation.findUnique({ where: { saleId } });
        const refundableAdvance = advance ? Math.max(0, advance.amountPaisa - advance.reversedPaisa) : 0;
        refundLimits.set(saleId, Math.min(credit, Math.max(0, sale.paidNowPaisa + refundableAdvance)));
      }
      // paidNowPaisa is reduced when a refund is posted and reversedPaisa tracks
      // released advance, so these balances already enforce the cumulative cap.
      const totalRefundLimit = [...refundLimits.values()].reduce((a, b) => a + b, 0);
      if (requestedRefund > totalRefundLimit) throw new Error(`Only ${(totalRefundLimit / 100).toFixed(2)} of paid money is refundable on these bills.`);

      const returnNo = await nextDocNo(tx, "RET", date);
      const r = await tx.materialReturn.create({
        data: {
          returnNo,
          date,
          clientId,
          saleId: selectedSaleId ?? planned[0].source.saleId,
          totalPaisa: total,
          refundPaisa: requestedRefund,
          reason: str(fd, "reason"),
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });
      returnId = r.id;

      let refundRemaining = requestedRefund;
      let costTotal = 0;
      for (const plannedLine of planned) {
        const { line, source } = plannedLine;
        const refundableBefore = refundLimits.get(source.saleId) ?? 0;
        const refundForLine = Math.min(refundRemaining, plannedLine.creditPaisa, refundableBefore);
        refundRemaining -= refundForLine;
        refundLimits.set(source.saleId, refundableBefore - refundForLine);
        if (refundForLine < plannedLine.creditPaisa) {
          // Any excess over the remaining bill due is a client advance, not a
          // negative receivable. The money posting below records that liability.
        }
        costTotal += plannedLine.costPaisa;
        await tx.materialReturnItem.create({
          data: {
            returnId: r.id,
            materialId: line.materialId ?? 0,
            saleId: source.saleId,
            originalSaleItemId: source.item.id,
            qtyMicro: plannedLine.restoredQtyMicro || plannedLine.requestedQtyMicro,
            unit: plannedLine.restoredUnit,
            ratePaisa: source.item.ratePaisa,
            amountPaisa: plannedLine.creditPaisa,
            discountReversedPaisa: plannedLine.discountPaisa,
            costPaisa: plannedLine.costPaisa,
            costKnown: plannedLine.costKnown,
          },
        });
        const sale = await tx.directSale.findUnique({ where: { id: source.saleId } });
        if (!sale) throw new Error("The source bill disappeared while posting the return.");
        const updated = await tx.directSale.update({
          where: { id: source.saleId },
          data: {
            returnCreditPaisa: { increment: plannedLine.creditPaisa },
            paidNowPaisa: { decrement: Math.min(refundForLine, sale.paidNowPaisa) },
            duePaisa: { decrement: Math.min(sale.duePaisa, Math.max(0, plannedLine.creditPaisa - refundForLine)) },
          },
        });
        await syncPendingBill(tx, updated);
        if (source.item.bookingItemId && sale.bookingId) {
          await restoreBookingSupply(tx, {
            saleId: source.saleId,
            bookingItemId: source.item.bookingItemId,
            qtyMicro: plannedLine.qtyInOriginalUnit,
            revenuePaisa: plannedLine.creditPaisa,
            costPaisa: plannedLine.costPaisa,
          });
          // A return reopens booked supply: advance for that value becomes
          // available to the booking again. It is not an additional cash refund.
          await reverseBookingAdvance(tx, source.saleId, plannedLine.creditPaisa);
          bookingIds.add(sale.bookingId);
        }
      }
      for (const bookingId of bookingIds) await refreshBookingStatus(tx, bookingId);
      await tx.materialReturn.update({ where: { id: r.id }, data: { costPaisa: costTotal } });

      if (requestedRefund > 0 && accountId) {
        await postMoney(tx, {
          accountId,
          date,
          amountPaisa: requestedRefund,
          direction: "OUT",
          partyType: clientId ? "CLIENT" : "OTHER",
          partyId: clientId,
          sourceType: "RETURN_REFUND",
          sourceId: r.id,
          reference: returnNo,
          notes: "Cash refund — separate from return credit",
          createdBy: user.username,
        });
      }
      await tx.requestReplay.create({
        data: { username: user.username, scope: "return", payloadHash: hash, resultType: "MaterialReturn", resultId: r.id, response: JSON.stringify({ returnNo }) },
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "returns", action: "CREATE", entityType: "MaterialReturn", entityId: r.id, detail: JSON.stringify({ returnNo, total, refund: requestedRefund, sales: [...sourceSaleIds] }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/returns/new", "error", (e as Error).message);
  }
  revalidatePath("/returns");
  revalidatePath("/sales");
  revalidatePath("/stock");
  revalidatePath("/bookings");
  back(`/returns?open=${returnId}`, "ok", "Return posted. Credit, stock and cash refund were recorded separately.");
}
