"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { str, bool, parseDate, int, isNextRedirect } from "@/lib/helpers";
import { postMoney, voidMoney } from "@/lib/ledger";
import { allocateDriverSettlementTx, driverBalanceTx } from "@/lib/driver-ledger";
import { payloadHash, priorReplay } from "@/lib/replay";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

/** Optional return path for forms posted from other pages (must stay internal). */
function nextPath(fd: FormData): string {
  const raw = str(fd, "next");
  return raw.startsWith("/") && !raw.startsWith("//") ? raw : "/delivery-persons";
}

export async function saveDriver(fd: FormData) {
  let user;
  try { user = await writeUser("delivery_persons", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/delivery-persons", "error", (e as Error).message); }

  const id = Number(fd.get("id") || 0);
  const name = str(fd, "name");
  if (!name) back("/delivery-persons", "error", "Driver name is required.");

  const data = {
    name,
    phone: str(fd, "phone"),
    vehicleNo: str(fd, "vehicleNo"),
    openingBalancePaisa: toPaisa(str(fd, "openingBalance")),
    openingBalanceDate: str(fd, "openingBalance") ? parseDate(fd.get("openingBalanceDate")) : null,
    isActive: fd.get("isActive") === null ? true : bool(fd, "isActive"),
  };

  if (id) {
    await prisma.deliveryPerson.update({ where: { id }, data });
    await prisma.auditLog.create({ data: { username: user.username, module: "delivery_persons", action: "UPDATE", entityType: "DeliveryPerson", entityId: id, detail: JSON.stringify({ name }) } });
    revalidatePath("/delivery-persons");
    back("/delivery-persons", "ok", "Delivery person updated.");
  }
  const driver = await prisma.deliveryPerson.create({ data });
  await prisma.auditLog.create({ data: { username: user.username, module: "delivery_persons", action: "CREATE", entityType: "DeliveryPerson", entityId: driver.id, detail: JSON.stringify({ name }) } });
  revalidatePath("/delivery-persons");
  back("/delivery-persons", "ok", "Delivery person added.");
}

/** Record rent owed to a driver for a trip. */
export async function saveDriverRent(fd: FormData) {
  const to = nextPath(fd);
  let user;
  try { user = await writeUser("delivery_persons", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back(to, "error", (e as Error).message); }
  const deliveryPersonId = int(fd, "deliveryPersonId");
  const rentPaisa = toPaisa(str(fd, "rent"));
  const hirePaisa = toPaisa(str(fd, "hire"));
  if (!deliveryPersonId) back(to, "error", "Pick a driver.");
  if (rentPaisa <= 0) back(to, "error", "Rent must be more than zero.");
  if (hirePaisa < 0) back(to, "error", "Hire charged to a client cannot be negative.");
  const driver = await prisma.deliveryPerson.findUnique({ where: { id: deliveryPersonId } });
  if (!driver?.isActive) back(to, "error", "Choose an active driver.");
  const date = parseDate(fd.get("date"));
  const hash = payloadHash(fd);
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "driver_rent", hash);
      if (replay) back(to, "ok", "Duplicate rent ignored; the original trip rent is already recorded.");
      const rent = await tx.deliveryRent.create({
        data: { date, deliveryPersonId, clientId: int(fd, "clientId") || null, rentPaisa, hirePaisa, notes: str(fd, "notes"), createdBy: user.username },
      });
      await tx.requestReplay.create({ data: { username: user.username, scope: "driver_rent", payloadHash: hash, resultType: "DeliveryRent", resultId: rent.id, response: "{}" } });
      await tx.auditLog.create({ data: { username: user.username, module: "delivery_persons", action: "RENT", entityType: "DeliveryRent", entityId: rent.id, detail: JSON.stringify({ deliveryPersonId, rentPaisa, hirePaisa }) } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back(to, "error", (e as Error).message);
  }
  revalidatePath("/delivery-persons");
  back(to, "ok", "Rent recorded.");
}

export async function voidDriverRent(fd: FormData) {
  const to = nextPath(fd);
  let user;
  try { user = await writeUser("delivery_persons", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back(to, "error", (e as Error).message); }
  const id = int(fd, "id");
  const rent = await prisma.deliveryRent.findUnique({ where: { id } });
  if (!rent) back(to, "error", "Rent row not found.");
  if (rent.isVoid) back(to, "error", "That rent is already void.");
  if (await prisma.driverPaymentAllocation.count({ where: { rentId: id, payment: { isVoid: false } } }) ||
      await prisma.driverWaiveAllocation.count({ where: { rentId: id, waiveOff: { isVoid: false } } }))
    back(to, "error", "This rent has settlements or waive-offs. Reverse those first.");
  try {
    await prisma.$transaction(async (tx) => {
      await tx.deliveryRent.update({ where: { id }, data: { isVoid: true, voidedAt: new Date() } });
      await tx.auditLog.create({ data: { username: user.username, module: "delivery_persons", action: "VOID_RENT", entityType: "DeliveryRent", entityId: id, detail: JSON.stringify({ rentPaisa: rent.rentPaisa }) } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back(to, "error", (e as Error).message);
  }
  revalidatePath("/delivery-persons");
  back(to, "ok", "Trip rent voided. No cash moved.");
}

/** Pay a driver, or revise an existing payment by voiding and reposting it. */
export async function payDriver(fd: FormData) {
  let user;
  try { user = await writeUser("payments", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/delivery-persons", "error", (e as Error).message); }

  const id = int(fd, "id");
  const deliveryPersonId = int(fd, "deliveryPersonId");
  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  const date = parseDate(fd.get("date"));
  const method = str(fd, "method", "CASH");
  if (!deliveryPersonId || !accountId) back("/delivery-persons", "error", "Driver and account are required.");
  if (amount <= 0) back("/delivery-persons", "error", "Amount must be more than zero.");
  const driver = await prisma.deliveryPerson.findUnique({ where: { id: deliveryPersonId } });
  if (!driver?.isActive) back("/delivery-persons", "error", "Choose an active driver.");
  if (id) {
    const existing = await prisma.deliveryPersonPayment.findUnique({ where: { id } });
    if (!existing || existing.deliveryPersonId !== deliveryPersonId) back("/delivery-persons", "error", "Payment not found for that driver.");
    if (existing.isVoid) back("/delivery-persons", "error", "A void payment cannot be revised.");
  }

  const hash = payloadHash(fd);
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "driver_payment", hash);
      if (replay) back("/delivery-persons", "ok", "Duplicate payment ignored; the original driver settlement is already posted.");
      if (id) {
        const old = await tx.deliveryPersonPayment.findUnique({ where: { id } });
        if (!old || old.isVoid) throw new Error("The payment being revised is no longer active.");
        await tx.deliveryPersonPayment.update({ where: { id }, data: { isVoid: true, voidedAt: new Date() } });
        await tx.driverPaymentAllocation.deleteMany({ where: { paymentId: id } });
        if (old.txId) await voidMoney(tx, old.txId, user.username);
      }
      const payment = await tx.deliveryPersonPayment.create({
        data: { deliveryPersonId, date, amountPaisa: amount, method, accountId, notes: str(fd, "notes"), createdBy: user.username },
      });
      const txId = await postMoney(tx, {
        accountId, date, amountPaisa: amount, direction: "OUT", method,
        partyType: "DRIVER", partyId: deliveryPersonId, sourceType: "DRIVER_PAYMENT", sourceId: payment.id,
        notes: str(fd, "notes") || "Driver settlement", createdBy: user.username,
      });
      await tx.deliveryPersonPayment.update({ where: { id: payment.id }, data: { txId } });
      await allocateDriverSettlementTx(tx, { deliveryPersonId, amountPaisa: amount, paymentId: payment.id, excludePaymentId: payment.id });
      await tx.requestReplay.create({ data: { username: user.username, scope: "driver_payment", payloadHash: hash, resultType: "DeliveryPersonPayment", resultId: payment.id, response: "{}" } });
      await tx.auditLog.create({ data: { username: user.username, module: "payments", action: id ? "DRIVER_PAYMENT_REVISE" : "DRIVER_PAYMENT", entityType: "DeliveryPersonPayment", entityId: payment.id, detail: JSON.stringify({ deliveryPersonId, amount, replaces: id || null }) } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/delivery-persons", "error", (e as Error).message);
  }
  revalidatePath("/delivery-persons");
  back("/delivery-persons", "ok", id ? "Driver payment revised; the old settlement was reversed." : "Driver paid and allocated oldest-first.");
}

export async function voidDriverPayment(fd: FormData) {
  let user;
  try { user = await writeUser("payments", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/delivery-persons", "error", (e as Error).message); }
  const id = int(fd, "id");
  const payment = await prisma.deliveryPersonPayment.findUnique({ where: { id } });
  if (!payment) back("/delivery-persons", "error", "Payment not found.");
  if (payment.isVoid) back("/delivery-persons", "error", "That payment is already void.");
  try {
    await prisma.$transaction(async (tx) => {
      await tx.deliveryPersonPayment.update({ where: { id }, data: { isVoid: true, voidedAt: new Date() } });
      await tx.driverPaymentAllocation.deleteMany({ where: { paymentId: id } });
      if (payment.txId) await voidMoney(tx, payment.txId, user.username);
      await tx.auditLog.create({ data: { username: user.username, module: "payments", action: "VOID_DRIVER_PAYMENT", entityType: "DeliveryPersonPayment", entityId: id, detail: JSON.stringify({ amountPaisa: payment.amountPaisa }) } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/delivery-persons", "error", (e as Error).message);
  }
  revalidatePath("/delivery-persons");
  back("/delivery-persons", "ok", "Driver payment voided and its cash posting reversed.");
}

/** Waive driver rent without cash; this is a P&L gain, never a driver credit. */
export async function waiveDriver(fd: FormData) {
  let user;
  try { user = await writeUser("delivery_persons", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/delivery-persons", "error", (e as Error).message); }
  const deliveryPersonId = int(fd, "deliveryPersonId");
  const amount = toPaisa(str(fd, "amount"));
  const reason = str(fd, "reason");
  if (!deliveryPersonId) back("/delivery-persons", "error", "Pick a driver.");
  if (amount <= 0) back("/delivery-persons", "error", "Amount must be more than zero.");
  if (!reason) back("/delivery-persons", "error", "A reason is required for a driver waive-off.");
  const driver = await prisma.deliveryPerson.findUnique({ where: { id: deliveryPersonId } });
  if (!driver?.isActive) back("/delivery-persons", "error", "Choose an active driver.");
  const date = parseDate(fd.get("date"));
  const hash = payloadHash(fd);
  try {
    await prisma.$transaction(async (tx) => {
      const replay = await priorReplay(tx, user.username, "driver_waive", hash);
      if (replay) back("/delivery-persons", "ok", "Duplicate waive-off ignored; the original driver adjustment is already recorded.");
      const outstanding = await driverBalanceTx(tx, deliveryPersonId);
      if (amount > outstanding) throw new Error(`Only ${(Math.max(0, outstanding) / 100).toFixed(2)} is owed to this driver. A waive-off cannot create a credit.`);
      const waive = await tx.driverWaiveOff.create({ data: { deliveryPersonId, date, amountPaisa: amount, reason, createdBy: user.username } });
      await allocateDriverSettlementTx(tx, { deliveryPersonId, amountPaisa: amount, waiveOffId: waive.id });
      await tx.requestReplay.create({ data: { username: user.username, scope: "driver_waive", payloadHash: hash, resultType: "DriverWaiveOff", resultId: waive.id, response: "{}" } });
      await tx.auditLog.create({ data: { username: user.username, module: "delivery_persons", action: "WAIVE_DRIVER", entityType: "DriverWaiveOff", entityId: waive.id, detail: JSON.stringify({ deliveryPersonId, amount, reason }) } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/delivery-persons", "error", (e as Error).message);
  }
  revalidatePath("/delivery-persons");
  back("/delivery-persons", "ok", "Driver rent waived. No cash moved.");
}

export async function voidDriverWaive(fd: FormData) {
  let user;
  try { user = await writeUser("delivery_persons", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/delivery-persons", "error", (e as Error).message); }
  const id = int(fd, "id");
  const waive = await prisma.driverWaiveOff.findUnique({ where: { id } });
  if (!waive) back("/delivery-persons", "error", "Waive-off not found.");
  if (waive.isVoid) back("/delivery-persons", "error", "That waive-off is already void.");
  try {
    await prisma.$transaction(async (tx) => {
      await tx.driverWaiveOff.update({ where: { id }, data: { isVoid: true, voidedAt: new Date() } });
      await tx.driverWaiveAllocation.deleteMany({ where: { waiveOffId: id } });
      await tx.auditLog.create({ data: { username: user.username, module: "delivery_persons", action: "VOID_DRIVER_WAIVE", entityType: "DriverWaiveOff", entityId: id, detail: JSON.stringify({ amountPaisa: waive.amountPaisa }) } });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/delivery-persons", "error", (e as Error).message);
  }
  revalidatePath("/delivery-persons");
  back("/delivery-persons", "ok", "Driver waive-off voided; the rent obligation was restored.");
}
