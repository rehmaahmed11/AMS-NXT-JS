import type { Prisma } from "@prisma/client";

export function bookingAdvanceAvailable(booking: {
  totalPaisa: number;
  advancePaisa: number;
  deliveredPaisa: number;
}): number {
  const unfulfilledValue = Math.max(0, booking.totalPaisa - booking.deliveredPaisa);
  const unappliedAdvance = Math.max(0, booking.advancePaisa - booking.deliveredPaisa);
  return Math.max(0, Math.min(unfulfilledValue, unappliedAdvance));
}

/** Recompute booking progress from its allocation ledger, never from mixed units. */
export async function refreshBookingStatus(tx: Prisma.TransactionClient, bookingId: number) {
  // Related rows are fetched explicitly (no relation `include`) so the query
  // works inside atomic transactions.
  const booking = await tx.booking.findUnique({ where: { id: bookingId } });
  if (!booking || booking.status === "CANCELLED") return;
  const [items, allocations, advances] = await Promise.all([
    tx.bookingItem.findMany({ where: { bookingId } }),
    tx.bookingAllocation.findMany({ where: { bookingId } }),
    tx.bookingAdvanceAllocation.findMany({ where: { bookingId } }),
  ]);
  // Legacy bookings have no allocation ledger. Leave their existing progress intact
  // until a real delivery is posted, rather than resetting it to an empty booking.
  const hasAllocationLedger = allocations.length > 0 || advances.length > 0;
  if (!hasAllocationLedger) return;
  const complete = items.every((item) => item.allocatedMicro >= item.qtyMicro);
  const anyDelivered = items.some((item) => item.allocatedMicro > 0);
  const status = complete ? "CLOSED" : anyDelivered ? "PARTIAL" : "OPEN";
  const deliveredValue = allocations.reduce((sum, allocation) => sum + allocation.revenuePaisa, 0);
  await tx.booking.update({ where: { id: bookingId }, data: { status, deliveredPaisa: Math.max(0, deliveredValue) } });
}

/** Restore booked quantity and recognized revenue for a partial return. */
export async function restoreBookingSupply(
  tx: Prisma.TransactionClient,
  input: { saleId: number; bookingItemId: number; qtyMicro: number; revenuePaisa: number; costPaisa: number },
) {
  const item = await tx.bookingItem.findUnique({ where: { id: input.bookingItemId } });
  if (!item) throw new Error("The booked line no longer exists.");
  const qty = Math.min(item.allocatedMicro, Math.max(0, input.qtyMicro));
  if (qty <= 0) return;
  await tx.bookingItem.update({
    where: { id: item.id },
    data: { allocatedMicro: { decrement: qty } },
  });
  const allocation = await tx.bookingAllocation.findFirst({
    where: { bookingItemId: item.id, saleId: input.saleId },
    orderBy: { id: "desc" },
  });
  if (allocation) {
    const remainingQty = allocation.qtyMicro - qty;
    const remainingRevenue = Math.max(0, allocation.revenuePaisa - Math.max(0, input.revenuePaisa));
    const remainingCost = Math.max(0, allocation.costPaisa - Math.max(0, input.costPaisa));
    if (remainingQty <= 0) await tx.bookingAllocation.delete({ where: { id: allocation.id } });
    else await tx.bookingAllocation.update({
      where: { id: allocation.id },
      data: { qtyMicro: remainingQty, revenuePaisa: remainingRevenue, costPaisa: remainingCost },
    });
  }
}

/** Release advance money that was applied to a returned delivery bill. */
export async function reverseBookingAdvance(
  tx: Prisma.TransactionClient,
  saleId: number,
  creditPaisa: number,
) {
  const applied = await tx.bookingAdvanceAllocation.findUnique({ where: { saleId } });
  if (!applied) return 0;
  const active = Math.max(0, applied.amountPaisa - applied.reversedPaisa);
  const reversed = Math.min(active, Math.max(0, creditPaisa));
  if (reversed > 0) {
    await tx.bookingAdvanceAllocation.update({
      where: { id: applied.id },
      data: { reversedPaisa: { increment: reversed } },
    });
  }
  return reversed;
}
