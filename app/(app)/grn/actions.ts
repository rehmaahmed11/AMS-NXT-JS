"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, mulPaisa } from "@/lib/money";
import { parseDate, str, int, isNextRedirect } from "@/lib/helpers";
import { parseLines } from "@/lib/lines";
import { nextDocNo } from "@/lib/seq";
import { postMoney } from "@/lib/ledger";
import { applySupplierAdvancesTx, grnPaidTx, supplierOutstandingTx } from "@/lib/supplier-ledger";
import { payloadHash, priorReplay } from "@/lib/replay";
import { synchronizeAccountPositions } from "@/lib/reconciliation";
import { allocateProportionally } from "@/lib/money";
import { receiveStock } from "@/lib/stock";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}


/**
 * Create a GRN.
 *
 * Rules enforced here:
 *  - a GRN receives and costs goods; it never pays the supplier
 *  - LANDED charges are spread across lines and capitalised into stock cost
 *  - EXPENSE charges affect profit once and never touch stock cost
 *  - a GRN never creates a supplier payment; settlement happens in payables
 *  - supplier credit = goods + landed + supplier-billed expenses only
 */
export async function createGrn(fd: FormData) {
  let user;
  try {
    user = await writeUser("grn", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/grn/new", "error", (e as Error).message);
  }

  const supplierId = int(fd, "supplierId");
  if (!supplierId) back("/grn/new", "error", "Choose a supplier.");

  let lines;
  try {
    lines = parseLines(fd.get("lines"));
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/grn/new", "error", (e as Error).message);
  }
  if (!lines.length) back("/grn/new", "error", "Add at least one material line with quantity and rate.");

  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) back("/grn/new", "error", "Supplier not found.");
  if (!supplier!.isActive) back("/grn/new", "error", "That supplier is suspended.");

  const date = parseDate(fd.get("date"));
  const subtotal = lines.reduce((a, l) => a + l.amountPaisa, 0);

  // landed charges (capitalised) and expenses (not capitalised)
  const landedCharge = Math.max(0, toPaisa(str(fd, "landedCharge")));
  const expenseCharge = Math.max(0, toPaisa(str(fd, "expenseCharge")));
  const expenseSupplierBilled = fd.get("expenseSupplierBilled") !== null;
  const landedLabel = str(fd, "landedLabel", "Freight");
  const expenseLabel = str(fd, "expenseLabel", "Unloading");

  const total = subtotal + landedCharge + (expenseSupplierBilled ? expenseCharge : 0);

  // materials must exist and be stock items
  const matIds = lines.filter((l) => l.materialId).map((l) => l.materialId!);
  const mats = await prisma.material.findMany({ where: { id: { in: matIds } } });
  const matById = new Map(mats.map((m) => [m.id, m]));
  for (const l of lines) {
    if (l.isService || !l.materialId) back("/grn/new", "error", "Every GRN line must be a stock material; services cannot be received.");
    const m = matById.get(l.materialId);
    if (!m) back("/grn/new", "error", "A selected material no longer exists.");
    if (!m!.isActive) back("/grn/new", "error", `${m!.name} is suspended.`);
    if (m!.isService) back("/grn/new", "error", `${m!.name} is a non-stock service and cannot be received.`);
    if (l.unit !== m!.unit && !(m!.isBagConvertible && [l.unit, m!.unit].every((unit) => ["KG", "BAGS"].includes(unit))))
      back("/grn/new", "error", `${m!.name} must use ${m!.unit} or its configured bag/weight conversion.`);
  }

  // landed cost per line, remainder pushed onto the largest line so cents add up
  const landedByLine = landedCharge
    ? allocateProportionally(landedCharge, lines.map((l) => l.amountPaisa))
    : lines.map(() => 0);

  let grnId = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const grnNo = await nextDocNo(tx, "GRN", date);
      const grn = await tx.grn.create({
        data: {
          grnNo,
          date,
          supplierId,
          invoiceNo: str(fd, "invoiceNo"),
          vehicleNo: str(fd, "vehicleNo"),
          notes: str(fd, "notes"),
          subtotalPaisa: subtotal,
          landedPaisa: landedCharge,
          expensePaisa: expenseCharge,
          totalPaisa: total,
          createdBy: user.username,
        },
      });
      grnId = grn.id;
      await applySupplierAdvancesTx(tx, supplierId, grn.id, total);

      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        const m = matById.get(l.materialId!)!;
        const landedShare = landedByLine[i];
        // Unit cost carries the landed share so FIFO issues the true cost:
        // (line landed share in paisa) spread over (quantity in whole units).
        const landedPerUnit = l.qtyMicro
          ? Math.round((landedShare * 1_000_000) / l.qtyMicro)
          : 0;
        const landedUnit = l.ratePaisa + landedPerUnit;

        const item = await tx.grnItem.create({
          data: {
            grnId: grn.id,
            materialId: m.id,
            qtyMicro: l.qtyMicro,
            unit: l.unit || m.unit,
            ratePaisa: l.ratePaisa,
            amountPaisa: l.amountPaisa,
            landedUnitPaisa: landedUnit,
          },
        });

        await receiveStock(tx, {
          materialId: m.id,
          qtyMicro: l.qtyMicro,
          unit: l.unit || m.unit,
          unitCostPaisa: landedUnit,
          date,
          kind: "GRN",
          sourceType: "GRN",
          sourceId: grn.id,
          sourceItemId: item.id,
          grnId: grn.id,
          grnItemId: item.id,
        });
      }

      if (landedCharge > 0) {
        await tx.grnCharge.create({
          data: { grnId: grn.id, kind: "LANDED", label: landedLabel, amountPaisa: landedCharge },
        });
      }

      if (expenseCharge > 0) {
        await tx.grnCharge.create({
          data: {
            grnId: grn.id,
            kind: "EXPENSE",
            label: expenseLabel,
            amountPaisa: expenseCharge,
            paidNow: false,
            supplierBilled: expenseSupplierBilled,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "grn",
          action: "CREATE",
          entityType: "Grn",
          entityId: grn.id,
          detail: JSON.stringify({ grnNo, subtotal, landedCharge, expenseCharge, expenseSupplierBilled, total }),
        },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/grn/new", "error", (e as Error).message);
  }

  revalidatePath("/grn");
  revalidatePath("/stock");
  back(`/grn/${grnId}`, "ok", "GRN received and stock updated.");
}

/** Void a GRN: reverses stock exactly once and keeps the identity intact. */
export async function voidGrn(fd: FormData) {
  let user;
  try {
    user = await writeUser("grn", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/grn", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const grn = await prisma.grn.findUnique({ where: { id }, include: { items: true } });
  if (!grn) back("/grn", "error", "GRN not found.");
  if (grn!.isVoid) back(`/grn/${id}`, "error", "That GRN is already void.");

  const layers = await prisma.grnAllocation.findMany({ where: { grnId: id } });
  const issued = layers.length
    ? await prisma.stockIssueAllocation.count({ where: { layerId: { in: layers.map((layer) => layer.id) } } })
    : 0;
  if (issued > 0) {
    back(`/grn/${id}`, "error", "Part of this GRN has already been issued. Reverse those issues first.");
  }
  if (await prisma.supplierPayment.count({ where: { grnId: id, isVoid: false } }) ||
      await prisma.supplierPaymentAllocation.count({ where: { grnId: id, payment: { isVoid: false } } }))
    back(`/grn/${id}`, "error", "Payments or advance allocations exist against this GRN. Void those payments first.");

  try {
    await prisma.$transaction(async (tx) => {
      for (const item of grn!.items) {
        await tx.stockMovement.create({
          data: {
            date: new Date(),
            materialId: item.materialId,
            qtyMicro: -item.qtyMicro,
            unit: item.unit,
            kind: "VOID_RESTORE",
            sourceType: "GRN_VOID",
            sourceId: id,
            ratePaisa: item.landedUnitPaisa,
            costPaisa: -mulPaisa(item.landedUnitPaisa, item.qtyMicro),
            notes: `Void of ${grn!.grnNo}`,
          },
        });
      }
      await tx.grnAllocation.updateMany({ where: { grnId: id }, data: { qtyRemainingMicro: 0 } });

      // reverse the expensed charge posting if there was one
      const charges = await tx.grnCharge.findMany({ where: { grnId: id, kind: "EXPENSE" } });
      for (const c of charges) {
        if (c.txId) {
          const t = await tx.accountTransaction.findUnique({ where: { id: c.txId } });
          if (t && !t.isVoid) {
            const posting = await tx.accountTransaction.update({ where: { id: t.id }, data: { isVoid: true, voidedAt: new Date() } });
            await synchronizeAccountPositions(tx, posting.accountId, posting.date);
          }
        }
      }

      await tx.grn.update({ where: { id }, data: { isVoid: true, voidedAt: new Date() } });
      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "grn",
          action: "VOID",
          entityType: "Grn",
          entityId: id,
          detail: JSON.stringify({ grnNo: grn!.grnNo }),
        },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back(`/grn/${id}`, "error", (e as Error).message);
  }

  revalidatePath("/grn");
  revalidatePath("/stock");
  back(`/grn/${id}`, "ok", "GRN voided; stock reversed and its payable removed.");
}

/** Pay a supplier, allocating the payment across canonical GRN obligations. */
export async function paySupplier(fd: FormData) {
  let user;
  try {
    user = await writeUser("payments", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/grn/payables", "error", (e as Error).message);
  }

  const supplierId = int(fd, "supplierId");
  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  const requestedGrnId = int(fd, "grnId") || null;
  const isAdvance = fd.get("isAdvance") !== null;
  if (!supplierId || !accountId) back("/grn/payables", "error", "Supplier and account are required.");
  if (amount <= 0) back("/grn/payables", "error", "Enter an amount greater than zero.");
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier || !supplier.isActive) back("/grn/payables", "error", "Choose an active supplier.");
  if (requestedGrnId) {
    const grn = await prisma.grn.findFirst({ where: { id: requestedGrnId, supplierId, isVoid: false } });
    if (!grn) back("/grn/payables", "error", "That GRN does not belong to the selected supplier.");
  }
  const date = parseDate(fd.get("date"));
  const hash = payloadHash(fd);
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "supplier_payment", hash);
      if (replay) back("/grn/payables", "ok", "Duplicate payment ignored; the original supplier payment is already posted.");
      const outstanding = await supplierOutstandingTx(tx, supplierId);
      if (!isAdvance && amount > outstanding)
        throw new Error(`The supplier has only ${(outstanding / 100).toFixed(2)} outstanding. Mark an excess explicitly as an advance.`);
      const grns = await tx.grn.findMany({
        where: { supplierId, isVoid: false, ...(requestedGrnId ? { id: requestedGrnId } : {}) },
        orderBy: [{ date: "asc" }, { id: "asc" }],
      });
      let remaining = amount;
      const allocations: { grnId: number; amountPaisa: number }[] = [];
      for (const grn of grns) {
        if (remaining <= 0) break;
        const open = Math.max(0, grn.totalPaisa - await grnPaidTx(tx, grn.id));
        const take = Math.min(open, remaining);
        if (take > 0) {
          allocations.push({ grnId: grn.id, amountPaisa: take });
          remaining -= take;
        }
      }
      if (requestedGrnId && remaining > 0 && !isAdvance)
        throw new Error(`The selected GRN has only ${(amount - remaining) / 100} outstanding. Use an unallocated advance for an excess.`);

      const p = await tx.supplierPayment.create({
        data: {
          supplierId,
          grnId: allocations[0]?.grnId ?? requestedGrnId,
          date,
          amountPaisa: amount,
          method: str(fd, "method", "CASH"),
          accountId,
          reference: str(fd, "reference"),
          notes: str(fd, "notes"),
          isAdvance: isAdvance || remaining > 0,
          createdBy: user.username,
        },
      });
      for (const allocation of allocations) {
        await tx.supplierPaymentAllocation.create({
          data: { paymentId: p.id, grnId: allocation.grnId, amountPaisa: allocation.amountPaisa },
        });
      }
      const txId = await postMoney(tx, {
        accountId,
        date,
        amountPaisa: amount,
        direction: "OUT",
        method: str(fd, "method", "CASH"),
        partyType: "SUPPLIER",
        partyId: supplierId,
        sourceType: "SUPPLIER_PAYMENT",
        sourceId: p.id,
        reference: str(fd, "reference"),
        notes: str(fd, "notes") || "Supplier settlement",
        createdBy: user.username,
      });
      await tx.supplierPayment.update({ where: { id: p.id }, data: { txId } });
      await tx.auditLog.create({
        data: { username: user.username, module: "payments", action: "SUPPLIER_PAYMENT", entityType: "SupplierPayment", entityId: p.id, detail: JSON.stringify({ supplierId, amount, allocations, advance: remaining > 0 || isAdvance }) },
      });
      await tx.requestReplay.create({
        data: { username: user.username, scope: "supplier_payment", payloadHash: hash, resultType: "SupplierPayment", resultId: p.id, response: JSON.stringify({ allocations }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/grn/payables", "error", (e as Error).message);
  }
  revalidatePath("/grn/payables");
  back("/grn/payables", "ok", "Supplier payment recorded and allocated.");
}

export async function voidSupplierPayment(fd: FormData) {
  let user;
  try {
    user = await writeUser("payments", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/grn/payables", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const p = await prisma.supplierPayment.findUnique({ where: { id } });
  if (!p) back("/grn/payables", "error", "Payment not found.");
  if (p!.isVoid) back("/grn/payables", "error", "Already void.");

  try {
    await prisma.$transaction(async (tx) => {
      await tx.supplierPayment.update({ where: { id }, data: { isVoid: true } });
      if (p!.txId) {
        const posting = await tx.accountTransaction.update({ where: { id: p!.txId }, data: { isVoid: true, voidedAt: new Date() } });
        await synchronizeAccountPositions(tx, posting.accountId, posting.date);
      }
      await tx.auditLog.create({
        data: { username: user.username, module: "payments", action: "VOID", entityType: "SupplierPayment", entityId: id, detail: "{}" },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/grn/payables", "error", (e as Error).message);
  }
  revalidatePath("/grn/payables");
  back("/grn/payables", "ok", "Payment voided.");
}
