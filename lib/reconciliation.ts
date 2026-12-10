import type { Prisma } from "@prisma/client";
import { accountBalance, postMoney } from "@/lib/ledger";

const COUNTER_ACCOUNTS = {
  COUNTER_LESS: "Counter Less",
  COUNTER_EXCESS: "Counter Excess",
} as const;

/** Reserved counter accounts are created lazily and never exposed as operating money. */
export async function ensureCounterAccount(tx: Prisma.TransactionClient, role: keyof typeof COUNTER_ACCOUNTS) {
  const name = COUNTER_ACCOUNTS[role];
  const existing = await tx.account.findFirst({ where: { role } });
  if (existing) return existing;
  return tx.account.create({ data: { name, kind: "COUNTER", role, isActive: true } });
}

/**
 * Move a difference between an operating account and its reserved counter account.
 * Total company value is unchanged; only the operating account is aligned.
 */
export async function postCounterAdjustment(
  tx: Prisma.TransactionClient,
  input: {
    accountId: number;
    date: Date;
    differencePaisa: number;
    sourceType: "CASH_DIFF" | "RECONCILIATION";
    sourceId: number;
    notes?: string;
    createdBy?: string;
  },
) {
  const difference = Math.trunc(input.differencePaisa);
  if (difference === 0) return null;
  const counter = await ensureCounterAccount(tx, difference < 0 ? "COUNTER_LESS" : "COUNTER_EXCESS");
  const operatingDirection = difference < 0 ? "OUT" : "IN";
  const counterDirection = difference < 0 ? "IN" : "OUT";
  const amount = Math.abs(difference);
  const reference = `${input.sourceType}-${input.sourceId}`;
  const accountTxId = await postMoney(tx, {
    accountId: input.accountId,
    date: input.date,
    amountPaisa: amount,
    direction: operatingDirection,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    reference,
    notes: input.notes || "Reconciliation difference",
    createdBy: input.createdBy,
    allowNegative: true,
    skipPositionSync: true,
  });
  const counterTxId = await postMoney(tx, {
    accountId: counter.id,
    date: input.date,
    amountPaisa: amount,
    direction: counterDirection,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    reference,
    notes: input.notes || "Reconciliation difference",
    createdBy: input.createdBy,
    allowReserved: true,
    allowNegative: true,
    skipPositionSync: true,
  });
  return { accountTxId, counterTxId };
}

/** Reverse both legs of a posted daily difference while preserving its history. */
export async function reverseDailyDifference(tx: Prisma.TransactionClient, differenceId: number) {
  const difference = await tx.cashDayDifference.findUnique({ where: { id: differenceId } });
  if (!difference || difference.status !== "POSTED") return;
  const ids = [difference.postedInTxId, difference.postedOutTxId, difference.resolutionInTxId, difference.resolutionOutTxId]
    .filter((id): id is number => typeof id === "number" && id > 0);
  if (ids.length) {
    await tx.accountTransaction.updateMany({
      where: { id: { in: ids }, isVoid: false },
      data: { isVoid: true, voidedAt: new Date() },
    });
  }
  await tx.cashDayDifference.update({ where: { id: differenceId }, data: { status: "REVERSED" } });
}

/**
 * Keep every saved count from this date forward aligned after a late posting.
 * The underlying book balance is calculated without the existing correction,
 * so an already-correct correction is not reversed by its own resync.
 */
export async function synchronizeAccountPositions(
  tx: Prisma.TransactionClient,
  accountId: number,
  fromDate: Date,
) {
  const positions = await tx.cashDayAccountPosition.findMany({
    where: { accountId, countedPaisa: { not: null }, positionDate: { gte: fromDate } },
    orderBy: [{ positionDate: "asc" }, { id: "asc" }],
  });
  for (const position of positions) {
    const end = new Date(position.positionDate.getTime() + 864e5 - 1);
    const active = await tx.cashDayDifference.findMany({
      where: { accountId, positionDate: position.positionDate, status: "POSTED" },
    });
    const accountLegIds = active.flatMap((row) => [row.postedInTxId, row.postedOutTxId])
      .filter((id): id is number => typeof id === "number" && id > 0);
    const legs = accountLegIds.length
      ? await tx.accountTransaction.findMany({ where: { id: { in: accountLegIds }, isVoid: false } })
      : [];
    const correctionEffect = legs.reduce((sum, leg) => sum + (leg.direction === "IN" ? leg.amountPaisa : -leg.amountPaisa), 0);
    const rawExpected = (await accountBalance(tx, accountId, end)) - correctionEffect;
    const counted = position.countedPaisa ?? 0;
    const desired = counted - rawExpected;
    const matches = active.length === 1
      && active[0].amountPaisa === Math.abs(desired)
      && active[0].kind === (desired < 0 ? "SHORT" : "OVER");
    if (!matches) {
      for (const difference of active) await reverseDailyDifference(tx, difference.id);
      if (desired !== 0) {
        const difference = await tx.cashDayDifference.create({
          data: {
            positionDate: position.positionDate,
            accountId,
            kind: desired < 0 ? "SHORT" : "OVER",
            amountPaisa: Math.abs(desired),
            status: "OPEN",
            notes: "Resynchronized after a late account posting",
          },
        });
        const posted = await postCounterAdjustment(tx, {
          accountId,
          date: position.positionDate,
          differencePaisa: desired,
          sourceType: "CASH_DIFF",
          sourceId: difference.id,
          notes: "Daily close resynchronization",
        });
        if (posted) {
          await tx.cashDayDifference.update({
            where: { id: difference.id },
            data: {
              status: "POSTED",
              postedInTxId: desired > 0 ? posted.accountTxId : null,
              postedOutTxId: desired < 0 ? posted.accountTxId : null,
              resolutionInTxId: desired < 0 ? posted.counterTxId : null,
              resolutionOutTxId: desired > 0 ? posted.counterTxId : null,
            },
          });
        }
      }
    }
    await tx.cashDayAccountPosition.update({
      where: { id: position.id },
      data: { expectedPaisa: rawExpected, differencePaisa: desired },
    });
  }
}
