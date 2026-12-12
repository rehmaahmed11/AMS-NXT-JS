"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { parseDate, str, int, isNextRedirect } from "@/lib/helpers";
import { clientBalanceTx, postMoney } from "@/lib/ledger";

function back(p: string, k: "ok" | "error", m: string): never {
  redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);
}

/**
 * A payment promise records an intention. Marking it kept does NOT post money:
 * the actual receipt is a separate Accounts action, and the two stay distinct.
 */
export async function createPromise(fd: FormData) {
  let user;
  try { user = await writeUser("collections", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/collections/promises", "error", (e as Error).message); }

  const clientId = int(fd, "clientId");
  const amount = toPaisa(str(fd, "amount"));
  if (!clientId) back("/collections/promises", "error", "Pick a client.");
  if (amount <= 0) back("/collections/promises", "error", "Enter an amount greater than zero.");

  try {
    await prisma.$transaction(async (tx) => {
      const p = await tx.paymentPromise.create({
        data: {
          clientId,
          amountPaisa: amount,
          dueAt: parseDate(fd.get("dueAt")),
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });
      await tx.paymentPromiseEvent.create({
        data: { promiseId: p.id, action: "CREATE", username: user.username, detail: JSON.stringify({ amount }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/collections/promises", "error", (e as Error).message);
  }
  revalidatePath("/collections/promises");
  back("/collections/promises", "ok", "Promise recorded. Remember: a promise is not a payment.");
}

export async function resolvePromise(fd: FormData) {
  let user;
  try { user = await writeUser("collections", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/collections/promises", "error", (e as Error).message); }

  const id = int(fd, "id");
  const status = str(fd, "status", "KEPT");
  if (!["KEPT", "BROKEN", "CANCELLED"].includes(status))
    back("/collections/promises", "error", "Unknown promise status.");

  const p = await prisma.paymentPromise.findUnique({ where: { id } });
  if (!p) back("/collections/promises", "error", "Promise not found.");

  try {
    await prisma.$transaction(async (tx) => {
      await tx.paymentPromise.update({
        where: { id },
        data: { status, resolvedAt: new Date() },
      });
      await tx.paymentPromiseEvent.create({
        data: { promiseId: id, action: status, username: user.username, detail: "{}" },
      });
      await tx.auditLog.create({
        data: {
          username: user.username, module: "collections", action: `PROMISE_${status}`,
          entityType: "PaymentPromise", entityId: id, detail: JSON.stringify({ amount: p!.amountPaisa }),
        },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/collections/promises", "error", (e as Error).message);
  }
  revalidatePath("/collections/promises");
  back("/collections/promises", "ok",
    status === "KEPT"
      ? "Marked kept. The money itself is still posted from Accounts — a kept promise posts nothing."
      : `Promise marked ${status.toLowerCase()}.`);
}

/** Waive off part of a client balance without any cash moving. */
export async function waiveOff(fd: FormData) {
  let user;
  try { user = await writeUser("collections", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/collections/receivables", "error", (e as Error).message); }

  const clientId = int(fd, "clientId");
  const amount = toPaisa(str(fd, "amount"));
  const reason = str(fd, "reason");
  if (!clientId) back("/collections/receivables", "error", "Pick a client.");
  if (amount <= 0) back("/collections/receivables", "error", "Enter an amount greater than zero.");
  if (!reason) back("/collections/receivables", "error", "A reason is required to waive off a balance.");

  try {
    await prisma.$transaction(async (tx) => {
      const outstanding = await clientBalanceTx(tx, clientId);
      if (amount > outstanding)
        throw new Error(`Only ${(Math.max(0, outstanding) / 100).toFixed(2)} is outstanding. A waive-off cannot create a client credit.`);
      const w = await tx.waiveOff.create({
        data: { clientId, date: parseDate(fd.get("date")), amountPaisa: amount, reason, createdBy: user.username },
      });
      await tx.auditLog.create({
        data: {
          username: user.username, module: "collections", action: "WAIVE_OFF",
          entityType: "WaiveOff", entityId: w.id, detail: JSON.stringify({ clientId, amount, reason }),
        },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/collections/receivables", "error", (e as Error).message);
  }
  revalidatePath("/collections/receivables");
  back("/collections/receivables", "ok", "Balance waived. No cash moved — this is not a refund.");
}

// ─── private client follow up ───

export async function createFollowupTab(fd: FormData) {
  let user;
  try { user = await writeUser("collections", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/collections/followup", "error", (e as Error).message); }

  const name = str(fd, "name");
  if (!name) back("/collections/followup", "error", "Tab name is required.");
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const exists = await prisma.clientFollowupTab.findFirst({ where: { OR: [{ slug }, { nameKey: name.toLowerCase() }] } });
  if (exists) back("/collections/followup", "error", "That tab already exists.");

  await prisma.clientFollowupTab.create({
    data: {
      name,
      nameKey: name.toLowerCase(),
      slug,
      sortOrder: (await prisma.clientFollowupTab.count()) + 1,
      isPrivate: fd.get("isPrivate") === "on",
      allowlist: JSON.stringify([user.username]),
    },
  });
  revalidatePath("/collections/followup");
  back("/collections/followup", "ok", "Follow-up tab created.");
}

export async function addFollowupNote(fd: FormData) {
  let user;
  try { user = await writeUser("collections", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/collections/followup", "error", (e as Error).message); }

  const body = str(fd, "body");
  if (!body) back("/collections/followup", "error", "Write the note first.");
  const tabId = int(fd, "tabId") || null;
  const clientId = int(fd, "clientId") || null;

  // a private tab is only readable by the usernames on its allowlist
  if (tabId) {
    const tab = await prisma.clientFollowupTab.findUnique({ where: { id: tabId } });
    if (!tab) back("/collections/followup", "error", "Tab not found.");
    if (tab!.isPrivate) {
      const allow = JSON.parse(tab!.allowlist || "[]") as string[];
      if (!allow.includes(user.username) && user.role !== "ROOT")
        back("/collections/followup", "error", "This private tab is not shared with you.");
    }
  }

  const client = clientId ? await prisma.client.findUnique({ where: { id: clientId } }) : null;

  try {
    await prisma.$transaction(async (tx) => {
      const note = await tx.clientFollowupNote.create({
        data: {
          tabId, clientId, clientName: client?.name ?? str(fd, "clientName"),
          body, outcome: str(fd, "outcome"), addedBy: user.username,
        },
      });
      await tx.clientFollowupEvent.create({
        data: { noteId: note.id, tabId, action: "CREATE", username: user.username, detail: JSON.stringify({ clientId }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/collections/followup", "error", (e as Error).message);
  }
  revalidatePath("/collections/followup");
  back("/collections/followup", "ok", "Note saved. A note is not a payment and posts nothing.");
}

export async function deleteFollowupNote(fd: FormData) {
  let user;
  try { user = await writeUser("collections", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/collections/followup", "error", (e as Error).message); }
  const id = int(fd, "id");
  const note = await prisma.clientFollowupNote.findUnique({ where: { id } });
  if (!note) back("/collections/followup", "error", "Note not found.");
  if (note!.addedBy !== user.username && user.role !== "ROOT" && user.role !== "ADMIN")
    back("/collections/followup", "error", "You can only delete your own notes.");
  if (note!.tabId) {
    const tab = await prisma.clientFollowupTab.findUnique({ where: { id: note!.tabId } });
    if (!tab) back("/collections/followup", "error", "The note's tab no longer exists.");
    if (tab!.isPrivate) {
      const allow = JSON.parse(tab!.allowlist || "[]") as string[];
      if (!allow.includes(user.username) && user.role !== "ROOT")
        back("/collections/followup", "error", "This private tab is not shared with you.");
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.clientFollowupEvent.create({
      data: { noteId: id, tabId: note!.tabId, action: "DELETE", username: user.username, detail: JSON.stringify({ body: note!.body }) },
    });
    await tx.clientFollowupNote.delete({ where: { id } });
  });
  revalidatePath("/collections/followup");
  back("/collections/followup", "ok", "Note deleted.");
}
