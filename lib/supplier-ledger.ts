import type { Prisma } from "@prisma/client";
import { supplierBalanceTx } from "./ledger";

/** Canonical settled amount for a GRN, including legacy direct-link payments. */
export async function grnPaidTx(tx: Prisma.TransactionClient, grnId: number): Promise<number> {
  // Resolved without relation filters so the query works inside atomic
  // transactions: allocations joined to their payment's void flag, plus
  // direct-link payments that carry no allocations at all.
  const [allocations, directPayments] = await Promise.all([
    tx.supplierPaymentAllocation.findMany({ where: { grnId }, select: { paymentId: true, amountPaisa: true } }),
    tx.supplierPayment.findMany({ where: { grnId, isVoid: false }, select: { id: true, amountPaisa: true } }),
  ]);
  const paymentIds = [...new Set([...allocations.map((row) => row.paymentId), ...directPayments.map((row) => row.id)])];
  const payments = paymentIds.length
    ? await tx.supplierPayment.findMany({ where: { id: { in: paymentIds } }, select: { id: true, isVoid: true } })
    : [];
  const voidPaymentIds = new Set(payments.filter((payment) => payment.isVoid).map((payment) => payment.id));
  const settled = allocations
    .filter((row) => !voidPaymentIds.has(row.paymentId))
    .reduce((sum, row) => sum + row.amountPaisa, 0);
  const allocatedPaymentIds = new Set(allocations.map((row) => row.paymentId));
  const legacy = directPayments
    .filter((row) => !allocatedPaymentIds.has(row.id))
    .reduce((sum, row) => sum + row.amountPaisa, 0);
  return settled + legacy;
}

/** Active advance money not yet consumed by a GRN allocation. */
export async function supplierAdvanceAvailableTx(tx: Prisma.TransactionClient, supplierId: number): Promise<number> {
  const payments = await advancePaymentsTx(tx, supplierId);
  return payments.reduce((sum, payment) => sum + Math.max(0, payment.amountPaisa - payment.appliedPaisa), 0);
}

/** Advance payments with their applied totals, oldest first (no relation selects). */
async function advancePaymentsTx(tx: Prisma.TransactionClient, supplierId: number) {
  const payments = await tx.supplierPayment.findMany({
    where: { supplierId, isVoid: false, isAdvance: true },
    select: { id: true, amountPaisa: true },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  const allocations = payments.length
    ? await tx.supplierPaymentAllocation.findMany({
        where: { paymentId: { in: payments.map((payment) => payment.id) } },
        select: { paymentId: true, amountPaisa: true },
      })
    : [];
  const appliedByPayment = new Map<number, number>();
  for (const allocation of allocations) {
    appliedByPayment.set(allocation.paymentId, (appliedByPayment.get(allocation.paymentId) ?? 0) + allocation.amountPaisa);
  }
  return payments.map((payment) => ({ ...payment, appliedPaisa: appliedByPayment.get(payment.id) ?? 0 }));
}

/** Positive payable after all active settlements, including unapplied advances. */
export async function supplierOutstandingTx(tx: Prisma.TransactionClient, supplierId: number): Promise<number> {
  return Math.max(0, await supplierBalanceTx(tx, supplierId));
}

/**
 * Consume oldest supplier advances against a newly received GRN. No cash moves:
 * this only links money already paid to the obligation it now settles.
 */
export async function applySupplierAdvancesTx(
  tx: Prisma.TransactionClient,
  supplierId: number,
  grnId: number,
  grnTotalPaisa: number,
): Promise<number> {
  let remaining = Math.max(0, grnTotalPaisa - await grnPaidTx(tx, grnId));
  if (!remaining) return 0;
  const payments = await advancePaymentsTx(tx, supplierId);
  let applied = 0;
  for (const payment of payments) {
    if (remaining <= 0) break;
    const available = Math.max(0, payment.amountPaisa - payment.appliedPaisa);
    const take = Math.min(available, remaining);
    if (take <= 0) continue;
    await tx.supplierPaymentAllocation.create({
      data: { paymentId: payment.id, grnId, amountPaisa: take },
    });
    remaining -= take;
    applied += take;
  }
  return applied;
}
