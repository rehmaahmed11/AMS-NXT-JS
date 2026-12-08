"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { parseDate, str, int } from "@/lib/helpers";
import { accountBalance } from "@/lib/ledger";

function back(p: string, k: "ok" | "error", m: string): never {
  redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);
}

/**
 * Close the day for one account.
 *
 * Expected is the book balance. Counted is what the drawer actually holds.
 * A difference is recorded and classified short/over — it never silently
 * rewrites history, and counting nothing is not the same as counting zero.
 */
export async function closeDay(fd: FormData) {
  let user;
  try { user = await writeUser("accounts"); }
  catch (e) { back("/accounts/daily-close", "error", (e as Error).message); }

  const date = parseDate(fd.get("date"));
  const accountId = int(fd, "accountId");
  const countedRaw = str(fd, "counted");
  if (!accountId) back("/accounts/daily-close", "error", "Pick an account to close.");
  if (countedRaw === "") back("/accounts/daily-close", "error", "Enter the counted amount — leave nothing blank.");

  const locked = await prisma.cashDayLock.findFirst({ where: { lockDate: date } });
  if (locked) back("/accounts/daily-close", "error", `Day ${date.toISOString().slice(0, 10)} is locked.`);

  const expected = await accountBalance(prisma as never, accountId, new Date(date.getTime() + 864e5 - 1));
  const counted = toPaisa(countedRaw);
  const diff = counted - expected;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.cashDayAccountPosition.upsert({
        where: { uq_cash_day_position: { positionDate: date, accountId } },
        create: {
          positionDate: date,
          accountId,
          expectedPaisa: expected,
          countedPaisa: counted,
          differencePaisa: diff,
          isLocked: true,
        },
        update: {
          expectedPaisa: expected,
          countedPaisa: counted,
          differencePaisa: diff,
          isLocked: true,
        },
      });

      if (diff !== 0) {
        await tx.cashDayDifference.create({
          data: {
            positionDate: date,
            accountId,
            kind: diff < 0 ? "SHORT" : "OVER",
            amountPaisa: Math.abs(diff),
            status: "OPEN",
            notes: str(fd, "notes"),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "accounts",
          action: "DAY_CLOSE",
          entityType: "CashDayAccountPosition",
          entityId: accountId,
          detail: JSON.stringify({ date: date.toISOString().slice(0, 10), expected, counted, diff }),
        },
      });
    });
  } catch (e) {
    back("/accounts/daily-close", "error", (e as Error).message);
  }

  revalidatePath("/accounts/daily-close");
  back("/accounts/daily-close", "ok", diff === 0 ? "Day closed — matched exactly." : `Day closed with a ${diff < 0 ? "short" : "over"} of ${(Math.abs(diff) / 100).toFixed(2)}.`);
}

/** Resolve a recorded difference by posting it to an account as a real adjustment. */
export async function resolveDifference(fd: FormData) {
  let user;
  try { user = await writeUser("accounts"); }
  catch (e) { back("/accounts/daily-close", "error", (e as Error).message); }

  const id = int(fd, "id");
  const accountId = int(fd, "accountId");
  const d = await prisma.cashDayDifference.findUnique({ where: { id } });
  if (!d) back("/accounts/daily-close", "error", "Difference not found.");
  if (d!.status !== "OPEN") back("/accounts/daily-close", "error", "That difference is already handled.");

  const { postMoney } = await import("@/lib/ledger");
  try {
    await prisma.$transaction(async (tx) => {
      // a shortage is money out; an overage is money in
      const txId = await postMoney(tx, {
        accountId,
        date: new Date(),
        amountPaisa: d!.amountPaisa,
        direction: d!.kind === "SHORT" ? "OUT" : "IN",
        sourceType: "CASH_DIFF",
        sourceId: id,
        notes: `Cash ${d!.kind.toLowerCase()} adjustment for ${d!.positionDate.toISOString().slice(0, 10)}`,
        allowNegative: true,
      });
      await tx.cashDayDifference.update({
        where: { id },
        data: { status: "POSTED", postedInTxId: d!.kind === "OVER" ? txId : null, postedOutTxId: d!.kind === "SHORT" ? txId : null },
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "accounts", action: "CASH_DIFF_POST", entityType: "CashDayDifference", entityId: id, detail: JSON.stringify({ kind: d!.kind, amount: d!.amountPaisa }) },
      });
    });
  } catch (e) {
    back("/accounts/daily-close", "error", (e as Error).message);
  }
  revalidatePath("/accounts/daily-close");
  back("/accounts/daily-close", "ok", "Difference posted to the account.");
}

export async function lockDay(fd: FormData) {
  let user;
  try { user = await writeUser("accounts"); }
  catch (e) { back("/accounts/daily-close", "error", (e as Error).message); }
  const date = parseDate(fd.get("date"));
  const existing = await prisma.cashDayLock.findFirst({ where: { lockDate: date } });
  if (existing) back("/accounts/daily-close", "error", "That day is already locked.");
  await prisma.cashDayLock.create({ data: { lockDate: date, lockedBy: user.username, notes: str(fd, "notes") } });
  revalidatePath("/accounts/daily-close");
  back("/accounts/daily-close", "ok", "Day locked.");
}
