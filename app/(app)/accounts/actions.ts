"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { adminUser, writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { parseDate, str, int, bool } from "@/lib/helpers";
import { postMoney, voidMoney } from "@/lib/ledger";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

export async function saveAccount(fd: FormData) {
  let user;
  try { user = await writeUser("accounts"); }
  catch (e) { back("/accounts", "error", (e as Error).message); }

  const id = int(fd, "id");
  const name = str(fd, "name");
  if (!name) back("/accounts", "error", "Account name is required.");
  const kind = str(fd, "kind", "CASH");
  if (!["CASH", "BANK"].includes(kind)) back("/accounts", "error", "Account kind must be cash or bank.");

  const data = {
    name,
    kind,
    number: str(fd, "number"),
    categoryId: int(fd, "categoryId") || null,
    openingBalancePaisa: toPaisa(str(fd, "openingBalance")),
    openingBalanceDate: str(fd, "openingBalance") ? parseDate(fd.get("openingBalanceDate")) : null,
    isActive: fd.get("isActive") === null ? true : bool(fd, "isActive"),
  };

  if (id) {
    await prisma.account.update({ where: { id }, data });
    await prisma.auditLog.create({ data: { username: user.username, module: "accounts", action: "UPDATE", entityType: "Account", entityId: id, detail: JSON.stringify({ name }) } });
    revalidatePath("/accounts");
    back("/accounts", "ok", "Account updated.");
  }
  const a = await prisma.account.create({ data });
  await prisma.auditLog.create({ data: { username: user.username, module: "accounts", action: "CREATE", entityType: "Account", entityId: a.id, detail: JSON.stringify({ name }) } });
  revalidatePath("/accounts");
  back("/accounts", "ok", "Account created.");
}

export async function toggleAccount(fd: FormData) {
  let user;
  try { user = await writeUser("accounts"); }
  catch (e) { back("/accounts", "error", (e as Error).message); }
  const id = int(fd, "id");
  const a = await prisma.account.findUnique({ where: { id } });
  if (!a) back("/accounts", "error", "Account not found.");
  await prisma.account.update({ where: { id }, data: { isActive: !a!.isActive } });
  await prisma.auditLog.create({ data: { username: user.username, module: "accounts", action: a!.isActive ? "SUSPEND" : "RESTORE", entityType: "Account", entityId: id, detail: "{}" } });
  revalidatePath("/accounts");
  back("/accounts", "ok", a!.isActive ? `${a!.name} suspended.` : `${a!.name} restored.`);
}

/** Move money between two accounts without creating or destroying it. */
export async function transferMoney(fd: FormData) {
  let user;
  try { user = await writeUser("accounts"); }
  catch (e) { back("/accounts/transfers", "error", (e as Error).message); }

  const fromId = int(fd, "fromId");
  const toId = int(fd, "toId");
  const amount = toPaisa(str(fd, "amount"));
  if (!fromId || !toId) back("/accounts/transfers", "error", "Pick both accounts.");
  if (fromId === toId) back("/accounts/transfers", "error", "Choose two different accounts.");
  if (amount <= 0) back("/accounts/transfers", "error", "Enter an amount greater than zero.");

  const date = parseDate(fd.get("date"));
  try {
    await prisma.$transaction(async (tx) => {
      const outId = await postMoney(tx, {
        accountId: fromId,
        date,
        amountPaisa: amount,
        direction: "OUT",
        sourceType: "TRANSFER",
        reference: str(fd, "reference"),
        notes: str(fd, "notes") || "Account transfer",
        createdBy: user.username,
      });
      await postMoney(tx, {
        accountId: toId,
        date,
        amountPaisa: amount,
        direction: "IN",
        sourceType: "TRANSFER",
        sourceId: outId,
        reference: str(fd, "reference"),
        notes: str(fd, "notes") || "Account transfer",
        createdBy: user.username,
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "accounts", action: "TRANSFER", entityType: "Account", detail: JSON.stringify({ fromId, toId, amount }) },
      });
    });
  } catch (e) {
    back("/accounts/transfers", "error", (e as Error).message);
  }
  revalidatePath("/accounts/transfers");
  revalidatePath("/accounts");
  back("/accounts/transfers", "ok", "Transfer posted.");
}

/** Manual receipt or payment not tied to a document. */
export async function manualPosting(fd: FormData) {
  let user;
  try { user = await writeUser("payments"); }
  catch (e) { back("/accounts/payments", "error", (e as Error).message); }

  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  const direction = str(fd, "direction", "IN");
  if (!accountId) back("/accounts/payments", "error", "Pick an account.");
  if (amount <= 0) back("/accounts/payments", "error", "Enter an amount greater than zero.");

  const partyType = str(fd, "partyType", "OTHER");
  const partyId = int(fd, "partyId") || null;
  if ((partyType === "CLIENT" || partyType === "SUPPLIER") && !partyId)
    back("/accounts/payments", "error", "Choose the party for this posting.");

  try {
    await prisma.$transaction(async (tx) => {
      await postMoney(tx, {
        accountId,
        date: parseDate(fd.get("date")),
        amountPaisa: amount,
        direction: direction === "OUT" ? "OUT" : "IN",
        partyType,
        partyId,
        sourceType: "MANUAL",
        reference: str(fd, "reference"),
        notes: str(fd, "notes"),
        createdBy: user.username,
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "payments", action: direction === "OUT" ? "PAYMENT" : "RECEIPT", entityType: "AccountTransaction", detail: JSON.stringify({ accountId, amount, partyType, partyId }) },
      });
    });
  } catch (e) {
    back("/accounts/payments", "error", (e as Error).message);
  }
  revalidatePath("/accounts/payments");
  revalidatePath("/accounts");
  back("/accounts/payments", "ok", "Posting recorded.");
}

export async function voidPosting(fd: FormData) {
  let user;
  try { user = await writeUser("accounts"); }
  catch (e) { back("/accounts/payments", "error", (e as Error).message); }
  try {
    await prisma.$transaction(async (tx) => {
      await voidMoney(tx, int(fd, "id"), user.username);
    });
  } catch (e) {
    back("/accounts/payments", "error", (e as Error).message);
  }
  revalidatePath("/accounts/payments");
  revalidatePath("/accounts");
  back("/accounts/payments", "ok", "Posting voided.");
}

/** Reconcile a cash or bank account against an actual counted balance. */
export async function reconcileAccount(fd: FormData) {
  let user;
  try { user = await writeUser("accounts"); }
  catch (e) { back("/accounts", "error", (e as Error).message); }

  const accountId = int(fd, "accountId");
  const actual = toPaisa(str(fd, "actual"));
  const date = parseDate(fd.get("date"));
  if (!accountId) back("/accounts", "error", "Pick an account.");

  const { accountBalance } = await import("@/lib/ledger");
  const book = await accountBalance(prisma as never, accountId);
  try {
    await prisma.accountReconciliation.create({
      data: {
        accountId,
        date,
        bookPaisa: book,
        actualPaisa: actual,
        differencePaisa: actual - book,
        status: actual === book ? "RESOLVED" : "OPEN",
        notes: str(fd, "notes"),
        createdBy: user.username,
      },
    });
    await prisma.auditLog.create({
      data: { username: user.username, module: "accounts", action: "RECONCILE", entityType: "Account", entityId: accountId, detail: JSON.stringify({ book, actual, difference: actual - book }) },
    });
  } catch (e) {
    back("/accounts", "error", (e as Error).message);
  }
  revalidatePath("/accounts");
  back("/accounts", "ok", `Reconciled. Difference ${(actual - book) / 100 >= 0 ? "+" : ""}${((actual - book) / 100).toFixed(2)}.`);
}

export async function saveCashFlowCategory(fd: FormData) {
  try { await writeUser("cashflow"); } catch (e) { back("/accounts/cashflow", "error", (e as Error).message); }
  const name = str(fd, "name");
  const direction = str(fd, "direction", "OUT");
  if (!name) back("/accounts/cashflow", "error", "Category name is required.");
  await prisma.cashFlowCategory.create({ data: { name, direction } });
  revalidatePath("/accounts/cashflow");
  back("/accounts/cashflow", "ok", "Category added.");
}

/** Post an operating expense or income item through the cash flow module. */
export async function postCashFlow(fd: FormData) {
  let user;
  try { user = await writeUser("cashflow"); }
  catch (e) { back("/accounts/cashflow", "error", (e as Error).message); }

  const accountId = int(fd, "accountId");
  const categoryId = int(fd, "categoryId");
  const amount = toPaisa(str(fd, "amount"));
  const direction = str(fd, "direction", "OUT");
  if (!accountId) back("/accounts/cashflow", "error", "Pick an account.");
  if (!categoryId) back("/accounts/cashflow", "error", "Pick a category.");
  if (amount <= 0) back("/accounts/cashflow", "error", "Enter an amount greater than zero.");

  try {
    await prisma.$transaction(async (tx) => {
      const entry = await tx.cashFlowEntry.create({
        data: {
          date: parseDate(fd.get("date")),
          categoryId,
          subcategoryId: int(fd, "subcategoryId") || null,
          partyId: int(fd, "partyId") || null,
          amountPaisa: amount,
          accountId,
          method: str(fd, "method", "CASH"),
          description: str(fd, "description"),
          createdBy: user.username,
        },
      });
      const txId = await postMoney(tx, {
        accountId,
        date: parseDate(fd.get("date")),
        amountPaisa: amount,
        direction: direction === "OUT" ? "OUT" : "IN",
        partyType: "CASHFLOW",
        sourceType: "CASHFLOW",
        sourceId: entry.id,
        notes: str(fd, "description"),
        createdBy: user.username,
      });
      await tx.cashFlowEntry.update({ where: { id: entry.id }, data: { txId } });
      await tx.cashFlowEntryAudit.create({
        data: { entryId: entry.id, action: "CREATE", after: JSON.stringify({ amount, direction }), username: user.username },
      });
    });
  } catch (e) {
    back("/accounts/cashflow", "error", (e as Error).message);
  }
  revalidatePath("/accounts/cashflow");
  back("/accounts/cashflow", "ok", "Entry posted.");
}

export async function voidCashFlow(fd: FormData) {
  let user;
  try { user = await writeUser("cashflow"); }
  catch (e) { back("/accounts/cashflow", "error", (e as Error).message); }
  const id = int(fd, "id");
  try {
    await prisma.$transaction(async (tx) => {
      const entry = await tx.cashFlowEntry.findUnique({ where: { id } });
      if (!entry) throw new Error("Entry not found.");
      if (entry!.isVoid) throw new Error("Already void.");
      if (entry!.txId) await tx.accountTransaction.update({ where: { id: entry!.txId }, data: { isVoid: true, voidedAt: new Date() } });
      await tx.cashFlowEntry.update({ where: { id }, data: { isVoid: true } });
      await tx.cashFlowEntryAudit.create({
        data: { entryId: id, action: "VOID", before: JSON.stringify({ amount: entry!.amountPaisa }), username: user.username },
      });
    });
  } catch (e) {
    back("/accounts/cashflow", "error", (e as Error).message);
  }
  revalidatePath("/accounts/cashflow");
  back("/accounts/cashflow", "ok", "Entry voided.");
}

/** Loan movements: money borrowed or repaid, tracked against a loan party. */
export async function saveLoanParty(fd: FormData) {
  try { await writeUser("loans"); } catch (e) { back("/accounts/loans", "error", (e as Error).message); }
  const name = str(fd, "name");
  if (!name) back("/accounts/loans", "error", "Party name is required.");
  await prisma.loanParty.create({
    data: { name, phone: str(fd, "phone"), openingBalancePaisa: toPaisa(str(fd, "openingBalance")) },
  });
  revalidatePath("/accounts/loans");
  back("/accounts/loans", "ok", "Loan party added.");
}

export async function addLoanMovement(fd: FormData) {
  let user;
  try { user = await writeUser("loans"); }
  catch (e) { back("/accounts/loans", "error", (e as Error).message); }

  const partyId = int(fd, "partyId");
  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  const direction = str(fd, "direction", "RECEIVED");
  if (!partyId) back("/accounts/loans", "error", "Pick a loan party.");
  if (!accountId) back("/accounts/loans", "error", "Pick an account.");
  if (amount <= 0) back("/accounts/loans", "error", "Enter an amount greater than zero.");

  try {
    await prisma.$transaction(async (tx) => {
      const m = await tx.loanMovement.create({
        data: {
          partyId, date: parseDate(fd.get("date")), amountPaisa: amount,
          direction, accountId, notes: str(fd, "notes"),
        },
      });
      const txId = await postMoney(tx, {
        accountId,
        date: parseDate(fd.get("date")),
        amountPaisa: amount,
        direction: direction === "RECEIVED" ? "IN" : "OUT",
        partyType: "LOAN",
        partyId,
        sourceType: "LOAN",
        sourceId: m.id,
        notes: str(fd, "notes"),
        createdBy: user.username,
      });
      await tx.loanMovement.update({ where: { id: m.id }, data: { txId } });
    });
  } catch (e) {
    back("/accounts/loans", "error", (e as Error).message);
  }
  revalidatePath("/accounts/loans");
  back("/accounts/loans", "ok", "Loan movement recorded.");
}
