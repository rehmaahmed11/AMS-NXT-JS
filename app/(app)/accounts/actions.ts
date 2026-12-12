"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { adminUser, writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { parseDate, str, int, bool, isNextRedirect } from "@/lib/helpers";
import { postMoney, voidMoney } from "@/lib/ledger";
import { postCounterAdjustment, synchronizeAccountPositions } from "@/lib/reconciliation";
import { payloadHash, priorReplay } from "@/lib/replay";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

export async function saveAccount(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts", "error", (e as Error).message); }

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
    const existing = await prisma.account.findUnique({ where: { id } });
    if (!existing) back("/accounts", "error", "Account not found.");
    if (existing!.role !== "OPERATING") back("/accounts", "error", "Reserved reconciliation accounts cannot be edited.");
    await prisma.account.update({ where: { id }, data });
    await prisma.auditLog.create({ data: { username: user.username, module: "accounts", action: "UPDATE", entityType: "Account", entityId: id, detail: JSON.stringify({ name }) } });
    revalidatePath("/accounts");
    back("/accounts", "ok", "Account updated.");
  }
  if (await prisma.account.findFirst({ where: { role: { not: "OPERATING" }, name } }))
    back("/accounts", "error", "That name is reserved for reconciliation.");
  const a = await prisma.account.create({ data });
  await prisma.auditLog.create({ data: { username: user.username, module: "accounts", action: "CREATE", entityType: "Account", entityId: a.id, detail: JSON.stringify({ name }) } });
  revalidatePath("/accounts");
  back("/accounts", "ok", "Account created.");
}

export async function toggleAccount(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts", "error", (e as Error).message); }
  const id = int(fd, "id");
  const a = await prisma.account.findUnique({ where: { id } });
  if (!a) back("/accounts", "error", "Account not found.");
  if (a!.role !== "OPERATING") back("/accounts", "error", "Reserved reconciliation accounts cannot be suspended.");
  await prisma.account.update({ where: { id }, data: { isActive: !a!.isActive } });
  await prisma.auditLog.create({ data: { username: user.username, module: "accounts", action: a!.isActive ? "SUSPEND" : "RESTORE", entityType: "Account", entityId: id, detail: "{}" } });
  revalidatePath("/accounts");
  back("/accounts", "ok", a!.isActive ? `${a!.name} suspended.` : `${a!.name} restored.`);
}

/** Move money between two accounts without creating or destroying it. */
export async function transferMoney(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/transfers", "error", (e as Error).message); }

  const fromId = int(fd, "fromId");
  const toId = int(fd, "toId");
  const amount = toPaisa(str(fd, "amount"));
  if (!fromId || !toId) back("/accounts/transfers", "error", "Pick both accounts.");
  if (fromId === toId) back("/accounts/transfers", "error", "Choose two different accounts.");
  if (amount <= 0) back("/accounts/transfers", "error", "Enter an amount greater than zero.");

  const date = parseDate(fd.get("date"));
  const hash = payloadHash(fd);
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "account_transfer", hash);
      if (replay) back(`/accounts/transfers`, "ok", "Duplicate submission ignored; the original account transfer is already posted.");
      const [from, to] = await Promise.all([
        tx.account.findUnique({ where: { id: fromId } }),
        tx.account.findUnique({ where: { id: toId } }),
      ]);
      if (!from || !to) throw new Error("Choose two valid accounts.");
      if (!from.isActive || !to.isActive) throw new Error("Both accounts must be active.");
      if (from.role !== "OPERATING" || to.role !== "OPERATING") throw new Error("Reserved reconciliation accounts cannot be used for transfers.");
      const transfer = await tx.accountTransfer.create({
        data: { fromAccountId: fromId, toAccountId: toId, date, amountPaisa: amount, reference: str(fd, "reference"), notes: str(fd, "notes"), createdBy: user.username },
      });
      const outTxId = await postMoney(tx, {
        accountId: fromId, date, amountPaisa: amount, direction: "OUT", sourceType: "TRANSFER", sourceId: transfer.id,
        reference: str(fd, "reference"), notes: str(fd, "notes") || "Account transfer", createdBy: user.username,
      });
      const inTxId = await postMoney(tx, {
        accountId: toId, date, amountPaisa: amount, direction: "IN", sourceType: "TRANSFER", sourceId: transfer.id,
        reference: str(fd, "reference"), notes: str(fd, "notes") || "Account transfer", createdBy: user.username,
      });
      await tx.accountTransfer.update({ where: { id: transfer.id }, data: { outTxId, inTxId } });
      await tx.requestReplay.create({ data: { username: user.username, scope: "account_transfer", payloadHash: hash, resultType: "AccountTransfer", resultId: transfer.id, response: "{}" } });
      await tx.auditLog.create({
        data: { username: user.username, module: "accounts", action: "TRANSFER", entityType: "AccountTransfer", entityId: transfer.id, detail: JSON.stringify({ fromId, toId, amount }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/transfers", "error", (e as Error).message);
  }
  revalidatePath("/accounts/transfers");
  revalidatePath("/accounts");
  back("/accounts/transfers", "ok", "Transfer posted.");
}

/** Reverse both legs of a transfer; the transfer row remains as history. */
export async function voidTransfer(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/transfers", "error", (e as Error).message); }
  const id = int(fd, "id");
  try {
    await prisma.$transaction(async (tx) => {
      const transfer = await tx.accountTransfer.findUnique({ where: { id } });
      if (!transfer) throw new Error("Transfer not found.");
      if (transfer.isVoid) throw new Error("That transfer is already void.");
      const legs = await tx.accountTransaction.findMany({ where: { sourceType: "TRANSFER", sourceId: id, isVoid: false } });
      if (legs.length !== 2) throw new Error("The transfer legs are incomplete; reversal was blocked.");
      for (const leg of legs) {
        await tx.accountTransaction.update({ where: { id: leg.id }, data: { isVoid: true, voidedAt: new Date() } });
        await synchronizeAccountPositions(tx, leg.accountId, leg.date);
      }
      await tx.accountTransfer.update({ where: { id }, data: { isVoid: true } });
      await tx.auditLog.create({ data: { username: user.username, module: "accounts", action: "VOID_TRANSFER", entityType: "AccountTransfer", entityId: id, detail: "{}" } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/transfers", "error", (e as Error).message);
  }
  revalidatePath("/accounts/transfers");
  revalidatePath("/accounts");
  back("/accounts/transfers", "ok", "Transfer reversed.");
}

/** Manual receipt or payment not tied to a document. */
export async function manualPosting(fd: FormData) {
  let user;
  try { user = await writeUser("payments", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/payments", "error", (e as Error).message); }

  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  const direction = str(fd, "direction", "IN") as "IN" | "OUT";
  if (!accountId) back("/accounts/payments", "error", "Pick an account.");
  if (amount <= 0) back("/accounts/payments", "error", "Enter an amount greater than zero.");

  if (!["IN", "OUT"].includes(direction)) back("/accounts/payments", "error", "Choose a valid posting direction.");
  const partyType = str(fd, "partyType", "OTHER");
  const partyId = int(fd, "partyId") || null;
  if (!["CLIENT", "SUPPLIER", "DRIVER", "LOAN", "OTHER"].includes(partyType))
    back("/accounts/payments", "error", "Choose a valid party type.");
  if (partyType === "OTHER" && partyId) back("/accounts/payments", "error", "An untyped posting cannot carry a party id.");
  if (partyType !== "OTHER") {
    if (!partyId) back("/accounts/payments", "error", "Choose the party for this posting.");
    const party = partyType === "CLIENT" ? await prisma.client.findUnique({ where: { id: partyId } })
      : partyType === "SUPPLIER" ? await prisma.supplier.findUnique({ where: { id: partyId } })
      : partyType === "DRIVER" ? await prisma.deliveryPerson.findUnique({ where: { id: partyId } })
      : await prisma.loanParty.findUnique({ where: { id: partyId } });
    if (!party) back("/accounts/payments", "error", "The selected party no longer exists.");
  }

  try {
    await prisma.$transaction(async (tx) => {
      await postMoney(tx, {
        accountId,
        date: parseDate(fd.get("date")),
        amountPaisa: amount,
        direction,
        partyType,
        partyId,
        sourceType: "MANUAL",
        reference: str(fd, "reference"),
        notes: str(fd, "notes"),
        createdBy: user.username,
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "payments", action: direction === "OUT" ? "PAYMENT" : "RECEIPT", entityType: "AccountTransaction", detail: JSON.stringify({ accountId, amount, direction, partyType, partyId }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/payments", "error", (e as Error).message);
  }
  revalidatePath("/accounts/payments");
  revalidatePath("/accounts");
  back("/accounts/payments", "ok", "Posting recorded.");
}

export async function voidPosting(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/payments", "error", (e as Error).message); }
  try {
    await prisma.$transaction(async (tx) => {
      const row = await tx.accountTransaction.findUnique({ where: { id: int(fd, "id") } });
      if (!row) throw new Error("Posting not found.");
      if (row.sourceType !== "MANUAL") throw new Error("Controlled payments must be reversed from their source document.");
      await voidMoney(tx, row.id, user.username);
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/payments", "error", (e as Error).message);
  }
  revalidatePath("/accounts/payments");
  revalidatePath("/accounts");
  back("/accounts/payments", "ok", "Posting voided.");
}

/** Reconcile a cash or bank account against an actual counted balance. */
export async function reconcileAccount(fd: FormData) {
  let user;
  try { user = await writeUser("accounts", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts", "error", (e as Error).message); }

  const accountId = int(fd, "accountId");
  const actual = toPaisa(str(fd, "actual"));
  const date = parseDate(fd.get("date"));
  if (!accountId) back("/accounts", "error", "Pick an account.");

  const { accountBalance } = await import("@/lib/ledger");
  const book = await accountBalance(prisma as never, accountId, new Date(date.getTime() + 864e5 - 1));
  try {
    await prisma.$transaction(async (tx) => {
      const account = await tx.account.findUnique({ where: { id: accountId } });
      if (!account || !account.isActive) throw new Error("Choose an active account.");
      if (account.role !== "OPERATING") throw new Error("Reserved reconciliation accounts cannot be reconciled here.");
      const reconciliation = await tx.accountReconciliation.create({
        data: {
          accountId, date, bookPaisa: book, actualPaisa: actual,
          differencePaisa: actual - book, status: "RESOLVED",
          notes: str(fd, "notes"), createdBy: user.username,
        },
      });
      if (actual !== book) {
        await postCounterAdjustment(tx, {
          accountId, date, differencePaisa: actual - book,
          sourceType: "RECONCILIATION", sourceId: reconciliation.id,
          notes: str(fd, "notes") || "Period account reconciliation",
          createdBy: user.username,
        });
        await synchronizeAccountPositions(tx, accountId, new Date(date.getTime() + 864e5));
      }
      await tx.auditLog.create({
        data: { username: user.username, module: "accounts", action: "RECONCILE", entityType: "AccountReconciliation", entityId: reconciliation.id, detail: JSON.stringify({ accountId, book, actual, difference: actual - book }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts", "error", (e as Error).message);
  }
  revalidatePath("/accounts");
  back("/accounts", "ok", `Reconciled. Difference ${(actual - book) / 100 >= 0 ? "+" : ""}${((actual - book) / 100).toFixed(2)} posted without changing total company money.`);
}

export async function saveCashFlowCategory(fd: FormData) {
  try { await writeUser("cashflow", fd); } catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/cashflow", "error", (e as Error).message); }
  const name = str(fd, "name");
  const direction = str(fd, "direction", "OUT");
  if (!name) back("/accounts/cashflow", "error", "Category name is required.");
  if (!["IN", "OUT"].includes(direction)) back("/accounts/cashflow", "error", "Choose a valid category direction.");
  await prisma.cashFlowCategory.create({ data: { name, direction } });
  revalidatePath("/accounts/cashflow");
  back("/accounts/cashflow", "ok", "Category added.");
}

/** Post an operating expense or income item through the cash flow module. */
export async function postCashFlow(fd: FormData) {
  let user;
  try { user = await writeUser("cashflow", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/cashflow", "error", (e as Error).message); }

  const accountId = int(fd, "accountId");
  const categoryId = int(fd, "categoryId");
  const amount = toPaisa(str(fd, "amount"));
  if (!accountId) back("/accounts/cashflow", "error", "Pick an account.");
  if (!categoryId) back("/accounts/cashflow", "error", "Pick a category.");
  if (amount <= 0) back("/accounts/cashflow", "error", "Enter an amount greater than zero.");
  const category = await prisma.cashFlowCategory.findUnique({ where: { id: categoryId } });
  if (!category || !category.isActive) back("/accounts/cashflow", "error", "Choose an active category.");
  const direction = category.direction === "IN" ? "IN" : "OUT";
  const subcategoryId = int(fd, "subcategoryId") || null;
  if (subcategoryId) {
    const sub = await prisma.cashFlowSubcategory.findUnique({ where: { id: subcategoryId } });
    if (!sub || sub.categoryId !== categoryId || !sub.isActive) back("/accounts/cashflow", "error", "That subcategory does not belong to the selected category.");
  }
  const hash = payloadHash(fd);

  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "cashflow", hash);
      if (replay) back("/accounts/cashflow", "ok", "Duplicate entry ignored; the original cash-flow entry is already posted.");
      const entry = await tx.cashFlowEntry.create({
        data: {
          date: parseDate(fd.get("date")),
          categoryId,
          subcategoryId,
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
        direction,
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
      await tx.requestReplay.create({ data: { username: user.username, scope: "cashflow", payloadHash: hash, resultType: "CashFlowEntry", resultId: entry.id, response: "{}" } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/cashflow", "error", (e as Error).message);
  }
  revalidatePath("/accounts/cashflow");
  back("/accounts/cashflow", "ok", "Entry posted.");
}

export async function voidCashFlow(fd: FormData) {
  let user;
  try { user = await writeUser("cashflow", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/cashflow", "error", (e as Error).message); }
  const id = int(fd, "id");
  try {
    await prisma.$transaction(async (tx) => {
      const entry = await tx.cashFlowEntry.findUnique({ where: { id } });
      if (!entry) throw new Error("Entry not found.");
      if (entry!.isVoid) throw new Error("Already void.");
      if (entry!.txId) {
        const posting = await tx.accountTransaction.update({ where: { id: entry!.txId }, data: { isVoid: true, voidedAt: new Date() } });
        await synchronizeAccountPositions(tx, posting.accountId, posting.date);
      }
      await tx.cashFlowEntry.update({ where: { id }, data: { isVoid: true } });
      await tx.cashFlowEntryAudit.create({
        data: { entryId: id, action: "VOID", before: JSON.stringify({ amount: entry!.amountPaisa }), username: user.username },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/accounts/cashflow", "error", (e as Error).message);
  }
  revalidatePath("/accounts/cashflow");
  back("/accounts/cashflow", "ok", "Entry voided.");
}

/** Loan movements: money borrowed or repaid, tracked against a loan party. */
export async function saveLoanParty(fd: FormData) {
  try { await writeUser("loans", fd); } catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/loans", "error", (e as Error).message); }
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
  try { user = await writeUser("loans", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/accounts/loans", "error", (e as Error).message); }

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
    if (isNextRedirect(e)) throw e;
    back("/accounts/loans", "error", (e as Error).message);
  }
  revalidatePath("/accounts/loans");
  back("/accounts/loans", "ok", "Loan movement recorded.");
}
