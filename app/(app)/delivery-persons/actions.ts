"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { str, bool, parseDate, int } from "@/lib/helpers";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

export async function saveDriver(fd: FormData) {
  let user;
  try { user = await writeUser("delivery_persons"); }
  catch (e) { back("/delivery-persons", "error", (e as Error).message); }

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
  const d = await prisma.deliveryPerson.create({ data });
  await prisma.auditLog.create({ data: { username: user.username, module: "delivery_persons", action: "CREATE", entityType: "DeliveryPerson", entityId: d.id, detail: JSON.stringify({ name }) } });
  revalidatePath("/delivery-persons");
  back("/delivery-persons", "ok", "Delivery person added.");
}

/** Record rent owed to a driver for a trip. */
export async function saveDriverRent(fd: FormData) {
  let user;
  try { user = await writeUser("delivery_persons"); }
  catch (e) { back("/delivery-persons", "error", (e as Error).message); }
  const deliveryPersonId = int(fd, "deliveryPersonId");
  const rentPaisa = toPaisa(str(fd, "rent"));
  if (!deliveryPersonId) back("/delivery-persons", "error", "Pick a driver.");
  if (rentPaisa <= 0) back("/delivery-persons", "error", "Rent must be more than zero.");
  await prisma.deliveryRent.create({
    data: {
      date: parseDate(fd.get("date")),
      deliveryPersonId,
      clientId: int(fd, "clientId") || null,
      rentPaisa,
      hirePaisa: toPaisa(str(fd, "hire")),
      notes: str(fd, "notes"),
    },
  });
  revalidatePath("/delivery-persons");
  revalidatePath("/deliveries");
  back("/delivery-persons", "ok", "Rent recorded.");
}

/** Pay a driver from an account. */
export async function payDriver(fd: FormData) {
  let user;
  try { user = await writeUser("payments"); }
  catch (e) { back("/delivery-persons", "error", (e as Error).message); }

  const deliveryPersonId = int(fd, "deliveryPersonId");
  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  if (!deliveryPersonId || !accountId) back("/delivery-persons", "error", "Driver and account are required.");
  if (amount <= 0) back("/delivery-persons", "error", "Amount must be more than zero.");

  const { postMoney } = await import("@/lib/ledger");
  try {
    await prisma.$transaction(async (tx) => {
      const p = await tx.deliveryPersonPayment.create({
        data: {
          deliveryPersonId,
          date: parseDate(fd.get("date")),
          amountPaisa: amount,
          method: str(fd, "method", "CASH"),
          accountId,
          notes: str(fd, "notes"),
        },
      });
      const txId = await postMoney(tx, {
        accountId,
        date: parseDate(fd.get("date")),
        amountPaisa: amount,
        direction: "OUT",
        partyType: "DRIVER",
        partyId: deliveryPersonId,
        sourceType: "DRIVER_PAYMENT",
        sourceId: p.id,
        notes: str(fd, "notes"),
        createdBy: user.username,
      });
      await tx.deliveryPersonPayment.update({ where: { id: p.id }, data: { txId } });
    });
  } catch (e) {
    back("/delivery-persons", "error", (e as Error).message);
  }
  revalidatePath("/delivery-persons");
  back("/delivery-persons", "ok", "Driver paid.");
}
