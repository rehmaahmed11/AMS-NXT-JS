import type { Prisma } from "@prisma/client";

/** Driver position: positive means the business owes the driver. */
export async function driverBalanceTx(tx: Prisma.TransactionClient, deliveryPersonId: number, upTo?: Date) {
  const driver = await tx.deliveryPerson.findUnique({ where: { id: deliveryPersonId } });
  if (!driver) return 0;
  const dateFilter = upTo ? { lte: upTo } : undefined;
  const [rents, payments, waivers] = await Promise.all([
    tx.deliveryRent.aggregate({
      where: { deliveryPersonId, isVoid: false, ...(dateFilter ? { date: dateFilter } : {}) },
      _sum: { rentPaisa: true },
    }),
    tx.deliveryPersonPayment.aggregate({
      where: { deliveryPersonId, isVoid: false, ...(dateFilter ? { date: dateFilter } : {}) },
      _sum: { amountPaisa: true },
    }),
    tx.driverWaiveOff.aggregate({
      where: { deliveryPersonId, isVoid: false, ...(dateFilter ? { date: dateFilter } : {}) },
      _sum: { amountPaisa: true },
    }),
  ]);
  const opened = driver.openingBalanceDate && upTo && driver.openingBalanceDate > upTo ? 0 : driver.openingBalancePaisa;
  return opened + (rents._sum.rentPaisa ?? 0) - (payments._sum.amountPaisa ?? 0) - (waivers._sum.amountPaisa ?? 0);
}

type DriverObligation = {
  rentId: number | null;
  date: Date;
  label: string;
  openPaisa: number;
};

/**
 * FIFO obligations for a driver. Opening balance is the oldest obligation;
 * canonical payment/waive allocations are consumed first and legacy unallocated
 * payments are applied oldest-first without rewriting historical rows.
 */
export async function driverObligationsTx(tx: Prisma.TransactionClient, deliveryPersonId: number, excludePaymentId?: number): Promise<DriverObligation[]> {
  const driver = await tx.deliveryPerson.findUnique({ where: { id: deliveryPersonId } });
  if (!driver) return [];
  const [rents, paymentAllocations, waiveAllocations, legacyPayments] = await Promise.all([
    tx.deliveryRent.findMany({ where: { deliveryPersonId, isVoid: false }, orderBy: [{ date: "asc" }, { id: "asc" }] }),
    tx.driverPaymentAllocation.findMany({
      where: { payment: { deliveryPersonId, isVoid: false } },
      select: { rentId: true, amountPaisa: true },
    }),
    tx.driverWaiveAllocation.findMany({
      where: { waiveOff: { deliveryPersonId, isVoid: false } },
      select: { rentId: true, amountPaisa: true },
    }),
    tx.deliveryPersonPayment.aggregate({
      where: { deliveryPersonId, isVoid: false, allocations: { none: {} }, ...(excludePaymentId ? { id: { not: excludePaymentId } } : {}) },
      _sum: { amountPaisa: true },
    }),
  ]);
  const allocated = new Map<number | null, number>();
  for (const row of [...paymentAllocations, ...waiveAllocations]) {
    const key = row.rentId ?? null;
    allocated.set(key, (allocated.get(key) ?? 0) + row.amountPaisa);
  }
  const obligations: DriverObligation[] = [];
  if (driver.openingBalancePaisa !== 0) {
    obligations.push({
      rentId: null,
      date: driver.openingBalanceDate ?? driver.createdAt,
      label: "Opening balance",
      openPaisa: Math.max(0, driver.openingBalancePaisa - (allocated.get(null) ?? 0)),
    });
  }
  for (const rent of rents) {
    obligations.push({
      rentId: rent.id,
      date: rent.date,
      label: `Rent #${rent.id}`,
      openPaisa: Math.max(0, rent.rentPaisa - (allocated.get(rent.id) ?? 0)),
    });
  }
  obligations.sort((a, b) => a.date.getTime() - b.date.getTime() || (a.rentId ?? 0) - (b.rentId ?? 0));
  let legacyRemaining = legacyPayments._sum.amountPaisa ?? 0;
  for (const obligation of obligations) {
    const take = Math.min(obligation.openPaisa, legacyRemaining);
    obligation.openPaisa -= take;
    legacyRemaining -= take;
  }
  return obligations.filter((obligation) => obligation.openPaisa > 0);
}

/** Allocate a payment or waive-off across oldest open driver obligations. */
export async function allocateDriverSettlementTx(
  tx: Prisma.TransactionClient,
  input: { deliveryPersonId: number; amountPaisa: number; paymentId?: number; waiveOffId?: number; excludePaymentId?: number },
) {
  if (!Number.isSafeInteger(input.amountPaisa) || input.amountPaisa <= 0) throw new Error("Driver settlement must be greater than zero.");
  if (Boolean(input.paymentId) === Boolean(input.waiveOffId)) throw new Error("Choose exactly one driver settlement source.");
  const obligations = await driverObligationsTx(tx, input.deliveryPersonId, input.excludePaymentId);
  const available = obligations.reduce((sum, obligation) => sum + obligation.openPaisa, 0);
  if (input.amountPaisa > available)
    throw new Error(`Only ${(available / 100).toFixed(2)} is unsettled for this driver. A settlement cannot create a credit.`);
  let remaining = input.amountPaisa;
  let rows = 0;
  for (const obligation of obligations) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, obligation.openPaisa);
    if (input.paymentId) {
      await tx.driverPaymentAllocation.create({ data: { paymentId: input.paymentId, rentId: obligation.rentId, amountPaisa: take } });
    } else {
      await tx.driverWaiveAllocation.create({ data: { waiveOffId: input.waiveOffId!, rentId: obligation.rentId, amountPaisa: take } });
    }
    remaining -= take;
    rows += 1;
  }
  return rows;
}
