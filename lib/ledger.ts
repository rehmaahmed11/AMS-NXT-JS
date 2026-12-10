import { Prisma } from "@prisma/client";

/**
 * The single posting door for money. A posting is a cash/bank movement on an
 * Account plus, where relevant, a party obligation effect. Document creation,
 * party obligation, cash movement and report rows stay separate concepts.
 */

export type PostArgs = {
  accountId: number;
  date: Date;
  amountPaisa: number; // always positive; direction carries the sign
  direction: "IN" | "OUT";
  method?: string;
  partyType?: string;
  partyId?: number | null;
  sourceType: string;
  sourceId?: number | null;
  reference?: string;
  notes?: string;
  createdBy?: string;
  allowNegative?: boolean;
  allowReserved?: boolean;
  skipPositionSync?: boolean;
};

export async function postMoney(
  tx: Prisma.TransactionClient,
  args: PostArgs
): Promise<number> {
  const amount = Math.abs(Math.trunc(args.amountPaisa));
  if (amount === 0) throw new Error("A posting must have a non-zero amount.");

  const account = await tx.account.findUnique({ where: { id: args.accountId } });
  if (!account) throw new Error("Account not found.");
  if (!account.isActive) throw new Error("That account is inactive.");
  if (account.role !== "OPERATING" && !args.allowReserved)
    throw new Error("That is a reserved reconciliation account and cannot be used for ordinary money movements.");

  if (args.direction === "OUT" && !args.allowNegative) {
    const bal = await accountBalance(tx, args.accountId);
    if (bal - amount < 0) {
      // Cash accounts may not go negative; bank accounts are allowed to show overdraft.
      if (account.kind === "CASH")
        throw new Error(
          `Not enough money in ${account.name}. Available balance is ${(bal / 100).toFixed(2)}.`
        );
    }
  }

  const row = await tx.accountTransaction.create({
    data: {
      accountId: args.accountId,
      date: args.date,
      amountPaisa: amount,
      direction: args.direction,
      method: args.method || (account.kind === "BANK" ? "BANK" : "CASH"),
      partyType: args.partyType || "",
      partyId: args.partyId ?? null,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      reference: args.reference || "",
      notes: args.notes || "",
      createdBy: args.createdBy || "",
    },
  });
  if (!args.skipPositionSync && !["CASH_DIFF", "RECONCILIATION"].includes(args.sourceType)) {
    const { synchronizeAccountPositions } = await import("./reconciliation");
    await synchronizeAccountPositions(tx, args.accountId, args.date);
  }
  return row.id;
}

export async function accountBalance(
  tx: Prisma.TransactionClient,
  accountId: number,
  upTo?: Date
): Promise<number> {
  const account = await tx.account.findUnique({ where: { id: accountId } });
  if (!account) return 0;

  const agg = await tx.accountTransaction.groupBy({
    by: ["direction"],
    where: {
      accountId,
      isVoid: false,
      ...(upTo ? { date: { lte: upTo } } : {}),
    },
    _sum: { amountPaisa: true },
  });
  const inSum = agg.find((a) => a.direction === "IN")?._sum.amountPaisa ?? 0;
  const outSum = agg.find((a) => a.direction === "OUT")?._sum.amountPaisa ?? 0;

  const opened = account.openingBalanceDate && upTo && account.openingBalanceDate > upTo
    ? 0
    : account.openingBalancePaisa;

  return opened + inSum - outSum;
}

/** Void a posting exactly once; never delete real money history. */
export async function voidMoney(
  tx: Prisma.TransactionClient,
  txId: number,
  username: string
) {
  const row = await tx.accountTransaction.findUnique({ where: { id: txId } });
  if (!row) throw new Error("Posting not found.");
  if (row.isVoid) throw new Error("That posting is already void.");
  await tx.accountTransaction.update({
    where: { id: txId },
    data: { isVoid: true, voidedAt: new Date() },
  });
  const { synchronizeAccountPositions } = await import("./reconciliation");
  await synchronizeAccountPositions(tx, row.accountId, row.date);
  await tx.accountingAuditLog.create({
    data: {
      action: "VOID",
      module: "accounts",
      entityType: "AccountTransaction",
      entityId: txId,
      username,
      detail: JSON.stringify({ amountPaisa: row.amountPaisa, direction: row.direction }),
    },
  });
}

/**
 * Client receivable position: positive means the client owes us.
 * Opening + billed sales - receipts + refunds - returns credit - waived.
 */
export async function clientBalanceTx(tx: Prisma.TransactionClient, clientId: number, upTo?: Date) {
  const client = await tx.client.findUnique({ where: { id: clientId } });
  if (!client) return 0;

  const dateFilter = upTo ? { lte: upTo } : undefined;
  const [sales, txRows, returns, waive] = await Promise.all([
    tx.directSale.aggregate({
      where: { clientId, isVoid: false, ...(dateFilter ? { date: dateFilter } : {}) },
      _sum: { totalPaisa: true },
    }),
    tx.accountTransaction.findMany({
      where: { isVoid: false, partyType: "CLIENT", partyId: clientId, ...(dateFilter ? { date: dateFilter } : {}) },
      select: { direction: true, amountPaisa: true },
    }),
    tx.materialReturn.aggregate({
      where: { clientId, isVoid: false, ...(dateFilter ? { date: dateFilter } : {}) },
      _sum: { totalPaisa: true },
    }),
    tx.waiveOff.aggregate({
      where: { clientId, ...(dateFilter ? { date: dateFilter } : {}) },
      _sum: { amountPaisa: true },
    }),
  ]);
  const paidIn = txRows.filter((row) => row.direction === "IN").reduce((sum, row) => sum + row.amountPaisa, 0);
  const refunded = txRows.filter((row) => row.direction === "OUT").reduce((sum, row) => sum + row.amountPaisa, 0);
  const opened = client.openingBalanceDate && upTo && client.openingBalanceDate > upTo ? 0 : client.openingBalancePaisa;
  return opened + (sales._sum.totalPaisa ?? 0) + refunded - paidIn - (returns._sum.totalPaisa ?? 0) - (waive._sum.amountPaisa ?? 0);
}

export async function clientBalance(clientId: number, upTo?: Date) {
  const { prisma } = await import("./db");
  return clientBalanceTx(prisma, clientId, upTo);
}

/** Supplier payable position: positive means we owe the supplier. */
export async function supplierBalanceTx(tx: Prisma.TransactionClient, supplierId: number, upTo?: Date) {
  const supplier = await tx.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return 0;
  const dateFilter = upTo ? { lte: upTo } : undefined;
  const [grns, pays] = await Promise.all([
    tx.grn.aggregate({
      where: { supplierId, isVoid: false, ...(dateFilter ? { date: dateFilter } : {}) },
      _sum: { totalPaisa: true },
    }),
    tx.supplierPayment.aggregate({
      where: { supplierId, isVoid: false, ...(dateFilter ? { date: dateFilter } : {}) },
      _sum: { amountPaisa: true },
    }),
  ]);
  const opened = supplier.openingBalanceDate && upTo && supplier.openingBalanceDate > upTo ? 0 : supplier.openingBalancePaisa;
  return opened + (grns._sum.totalPaisa ?? 0) - (pays._sum.amountPaisa ?? 0);
}

export async function supplierBalance(supplierId: number, upTo?: Date) {
  const { prisma } = await import("./db");
  return supplierBalanceTx(prisma, supplierId, upTo);
}

/** Delivery person position: positive means we owe the driver. */
export async function driverBalance(deliveryPersonId: number, upTo?: Date) {
  const [{ prisma }, { driverBalanceTx }] = await Promise.all([import("./db"), import("./driver-ledger")]);
  return driverBalanceTx(prisma, deliveryPersonId, upTo);
}

export async function loanBalance(partyId: number) {
  const { prisma } = await import("./db");
  const p = await prisma.loanParty.findUnique({ where: { id: partyId } });
  if (!p) return 0;
  const mv = await prisma.loanMovement.findMany({
    where: { partyId, isVoid: false },
    select: { direction: true, amountPaisa: true },
  });
  const recv = mv.filter((m) => m.direction === "RECEIVED").reduce((a, b) => a + b.amountPaisa, 0);
  const paid = mv.filter((m) => m.direction === "PAID").reduce((a, b) => a + b.amountPaisa, 0);
  return p.openingBalancePaisa + recv - paid;
}
