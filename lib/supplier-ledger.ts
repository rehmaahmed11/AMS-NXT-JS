import type { Prisma } from "@prisma/client";
import { supplierBalanceTx } from "./ledger";

/** Canonical settled amount for a GRN, including legacy direct-link payments. */
export async function grnPaidTx(tx: Prisma.TransactionClient, grnId: number): Promise<number> {
  const [allocations, legacy] = await Promise.all([
    tx.supplierPaymentAllocation.aggregate({
      where: { grnId, payment: { isVoid: false } },
      _sum: { amountPaisa: true },
    }),
    tx.supplierPayment.aggregate({
      where: { grnId, isVoid: false, allocations: { none: {} } },
      _sum: { amountPaisa: true },
    }),
  ]);
  return (allocations._sum.amountPaisa ?? 0) + (legacy._sum.amountPaisa ?? 0);
}

/** Active advance money not yet consumed by a GRN allocation. */
export async function supplierAdvanceAvailableTx(tx: Prisma.TransactionClient, supplierId: number): Promise<number> {
  const payments = await tx.supplierPayment.findMany({
    where: { supplierId, isVoid: false, isAdvance: true },
    select: { id: true, amountPaisa: true, allocations: { select: { amountPaisa: true } } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  return payments.reduce((sum, payment) => {
    const applied = payment.allocations.reduce((total, allocation) => total + allocation.amountPaisa, 0);
    return sum + Math.max(0, payment.amountPaisa - applied);
  }, 0);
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
  const payments = await tx.supplierPayment.findMany({
    where: { supplierId, isVoid: false, isAdvance: true },
    select: { id: true, amountPaisa: true, allocations: { select: { amountPaisa: true } } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  let applied = 0;
  for (const payment of payments) {
    if (remaining <= 0) break;
    const allocated = payment.allocations.reduce((sum, allocation) => sum + allocation.amountPaisa, 0);
    const available = Math.max(0, payment.amountPaisa - allocated);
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
