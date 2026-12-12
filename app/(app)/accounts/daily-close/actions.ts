"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { parseDate, str, int, isNextRedirect } from "@/lib/helpers";
import { accountBalance } from "@/lib/ledger";
import { postCounterAdjustment, reverseDailyDifference, synchronizeAccountPositions } from "@/lib/reconciliation";

function back(p: string, k: "ok" | "error", m: string): never {
  redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);
}

/** Close one account day and align it to the physical count with a paired transfer. */
export async function closeDay(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/daily-close", "error", (e as Error).message); }

  const date = parseDate(fd.get("date"));
  const accountId = int(fd, "accountId");
  const countedRaw = str(fd, "counted");
  if (!accountId) back("/accounts/daily-close", "error", "Pick an account to close.");
  if (countedRaw === "") back("/accounts/daily-close", "error", "Enter the counted amount — leave nothing blank.");
  const counted = toPaisa(countedRaw);
  let closeMessage = "Day closed.";

  try {
    await prisma.$transaction(async (tx) => {
      if (await tx.cashDayLock.findFirst({ where: { lockDate: date } }))
        throw new Error(`Day ${date.toISOString().slice(0, 10)} is locked.`);
      const account = await tx.account.findUnique({ where: { id: accountId } });
      if (!account || !account.isActive || account.role !== "OPERATING")
        throw new Error("Choose an active operating account.");
      const existing = await tx.cashDayAccountPosition.findUnique({
        where: { uq_cash_day_position: { positionDate: date, accountId } },
      });
      if (existing?.isLocked) throw new Error("That account day is already closed. Unlock it before recounting.");

      const dayEnd = new Date(date.getTime() + 864e5 - 1);
      const opening = await accountBalance(tx, accountId, new Date(date.getTime() - 1));
      const movement = await tx.accountTransaction.groupBy({
        by: ["direction"],
        where: { accountId, isVoid: false, date: { gte: date, lte: dayEnd } },
        _sum: { amountPaisa: true },
      });
      const inPaisa = movement.find((row) => row.direction === "IN")?._sum.amountPaisa ?? 0;
      const outPaisa = movement.find((row) => row.direction === "OUT")?._sum.amountPaisa ?? 0;
      const expected = opening + inPaisa - outPaisa;
      const diff = counted - expected;
      closeMessage = diffMessage(counted, expected);

      const previous = await tx.cashDayDifference.findMany({
        where: { accountId, positionDate: date, status: "POSTED" },
      });
      for (const difference of previous) await reverseDailyDifference(tx, difference.id);

      await tx.cashDayAccountPosition.upsert({
        where: { uq_cash_day_position: { positionDate: date, accountId } },
        create: {
          positionDate: date, accountId, openingPaisa: opening, inPaisa, outPaisa,
          expectedPaisa: expected, countedPaisa: counted, differencePaisa: diff, isLocked: true,
        },
        update: {
          openingPaisa: opening, inPaisa, outPaisa, expectedPaisa: expected,
          countedPaisa: counted, differencePaisa: diff, isLocked: true,
        },
      });

      if (diff !== 0) {
        const difference = await tx.cashDayDifference.create({
          data: {
            positionDate: date, accountId, kind: diff < 0 ? "SHORT" : "OVER",
            amountPaisa: Math.abs(diff), status: "OPEN", notes: str(fd, "notes"),
          },
        });
        const posted = await postCounterAdjustment(tx, {
          accountId, date, differencePaisa: diff, sourceType: "CASH_DIFF", sourceId: difference.id,
          notes: str(fd, "notes") || "Daily physical count", createdBy: user.username,
        });
        if (posted) {
          await tx.cashDayDifference.update({
            where: { id: difference.id },
            data: {
              status: "POSTED",
              postedInTxId: diff > 0 ? posted.accountTxId : null,
              postedOutTxId: diff < 0 ? posted.accountTxId : null,
              resolutionInTxId: diff < 0 ? posted.counterTxId : null,
              resolutionOutTxId: diff > 0 ? posted.counterTxId : null,
            },
          });
        }
      }
      await tx.auditLog.create({
        data: {
          username: user.username, module: "accounts", action: "DAY_CLOSE",
          entityType: "CashDayAccountPosition", entityId: accountId,
          detail: JSON.stringify({ date: date.toISOString().slice(0, 10), expected, counted, diff }),
        },
      });
      await synchronizeAccountPositions(tx, accountId, new Date(date.getTime() + 864e5));
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/daily-close", "error", (e as Error).message);
  }
  revalidatePath("/accounts/daily-close");
  back("/accounts/daily-close", "ok", closeMessage);
}

/** Resolve a legacy/open difference with the same paired posting rule. */
export async function resolveDifference(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/daily-close", "error", (e as Error).message); }
  const id = int(fd, "id");
  const accountId = int(fd, "accountId");
  const difference = await prisma.cashDayDifference.findUnique({ where: { id } });
  if (!difference) back("/accounts/daily-close", "error", "Difference not found.");
  if (difference.status !== "OPEN") back("/accounts/daily-close", "error", "That difference is already handled.");
  if (difference.accountId !== accountId) back("/accounts/daily-close", "error", "The account does not match this difference.");

  try {
    await prisma.$transaction(async (tx) => {
      const signed = difference.kind === "SHORT" ? -difference.amountPaisa : difference.amountPaisa;
      const posted = await postCounterAdjustment(tx, {
        accountId, date: difference.positionDate, differencePaisa: signed,
        sourceType: "CASH_DIFF", sourceId: id,
        notes: difference.notes || "Daily difference adjustment", createdBy: user.username,
      });
      if (posted) {
        await tx.cashDayDifference.update({
          where: { id },
          data: {
            status: "POSTED",
            postedInTxId: signed > 0 ? posted.accountTxId : null,
            postedOutTxId: signed < 0 ? posted.accountTxId : null,
            resolutionInTxId: signed < 0 ? posted.counterTxId : null,
            resolutionOutTxId: signed > 0 ? posted.counterTxId : null,
          },
        });
      }
      await tx.auditLog.create({
        data: { username: user.username, module: "accounts", action: "CASH_DIFF_POST", entityType: "CashDayDifference", entityId: id, detail: JSON.stringify({ kind: difference.kind, amount: difference.amountPaisa }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/daily-close", "error", (e as Error).message);
  }
  revalidatePath("/accounts/daily-close");
  back("/accounts/daily-close", "ok", "Difference posted as a balanced transfer.");
}

export async function lockDay(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/daily-close", "error", (e as Error).message); }
  const date = parseDate(fd.get("date"));
  try {
    await prisma.$transaction(async (tx) => {
      if (await tx.cashDayLock.findFirst({ where: { lockDate: date } })) throw new Error("That day is already locked.");
      await tx.cashDayLock.create({ data: { lockDate: date, lockedBy: user.username, notes: str(fd, "notes") } });
      await tx.cashDayAccountPosition.updateMany({ where: { positionDate: date }, data: { isLocked: true } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/daily-close", "error", (e as Error).message);
  }
  revalidatePath("/accounts/daily-close");
  back("/accounts/daily-close", "ok", "Day locked.");
}

/** Unlocking preserves counts and aligned postings; it only permits a recount. */
export async function unlockDay(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/daily-close", "error", (e as Error).message); }
  const date = parseDate(fd.get("date"));
  try {
    await prisma.$transaction(async (tx) => {
      await tx.cashDayLock.deleteMany({ where: { lockDate: date } });
      await tx.cashDayAccountPosition.updateMany({ where: { positionDate: date }, data: { isLocked: false } });
      await tx.auditLog.create({ data: { username: user.username, module: "accounts", action: "DAY_UNLOCK", entityType: "CashDayLock", detail: JSON.stringify({ date: date.toISOString().slice(0, 10) }) } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/daily-close", "error", (e as Error).message);
  }
  revalidatePath("/accounts/daily-close");
  back("/accounts/daily-close", "ok", "Day unlocked. Counts and postings were preserved.");
}

function diffMessage(counted: number, expected: number) {
  const diff = counted - expected;
  return diff === 0
    ? "Day closed — matched exactly."
    : `Day closed with a ${diff < 0 ? "short" : "over"} of ${(Math.abs(diff) / 100).toFixed(2)} and aligned with a balanced transfer.`;
}
