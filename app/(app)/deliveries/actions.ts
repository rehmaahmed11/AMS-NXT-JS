"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { str, int, parseDate, isNextRedirect } from "@/lib/helpers";
import { parseLines } from "@/lib/lines";
import { nextDocNo } from "@/lib/seq";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

/** Create a dispatch record on the deliveries board. */
export async function createDelivery(fd: FormData) {
  let user;
  try { user = await writeUser("sales", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/deliveries", "error", (e as Error).message); }

  const date = parseDate(fd.get("date"));
  const saleId = int(fd, "saleId") || null;
  const deliveryPersonId = int(fd, "deliveryPersonId") || null;
  const clientId = int(fd, "clientId") || null;
  const vehicleNo = str(fd, "vehicleNo");
  const freightPaisa = Math.max(0, toPaisa(str(fd, "freight")));
  const notes = str(fd, "notes");

  let lines;
  try { lines = parseLines(fd.get("lines")); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/deliveries", "error", (e as Error).message); }
  const items = lines.filter((l) => !l.isService && l.materialId && l.qtyMicro > 0);
  if (!items.length) back("/deliveries", "error", "Add at least one material line with a quantity.");

  if (saleId && !(await prisma.directSale.findFirst({ where: { id: saleId, isVoid: false } })))
    back("/deliveries", "error", "That sale no longer exists.");
  if (deliveryPersonId && !(await prisma.deliveryPerson.findFirst({ where: { id: deliveryPersonId, isActive: true } })))
    back("/deliveries", "error", "Pick an active driver.");
  if (clientId && !(await prisma.client.findUnique({ where: { id: clientId } })))
    back("/deliveries", "error", "That client no longer exists.");

  let deliveryNo = "";
  try {
    await prisma.$transaction(async (tx) => {
      deliveryNo = await nextDocNo(tx, "DLV", date);
      const delivery = await tx.delivery.create({
        data: { deliveryNo, date, clientId, saleId, deliveryPersonId, vehicleNo, freightPaisa, status: "PENDING", notes },
      });
      // createMany is not supported inside atomic transactions — loop creates.
      for (const l of items) {
        await tx.deliveryItem.create({
          data: { deliveryId: delivery.id, materialId: l.materialId!, qtyMicro: l.qtyMicro, unit: l.unit },
        });
      }
      await tx.auditLog.create({
        data: {
          username: user.username, module: "sales", action: "CREATE",
          entityType: "Delivery", entityId: delivery.id,
          detail: JSON.stringify({ deliveryNo, items: items.length, freightPaisa }),
        },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/deliveries", "error", (e as Error).message);
  }
  revalidatePath("/deliveries");
  back("/deliveries", "ok", `${deliveryNo} added to the board as pending.`);
}

/** Status transitions on the dispatch board. */
const TRANSITIONS: Record<string, { from: string; to: string; action: string }> = {
  dispatch: { from: "PENDING", to: "DISPATCHED", action: "DISPATCH" },
  reopen: { from: "DISPATCHED", to: "PENDING", action: "REOPEN" },
  deliver: { from: "DISPATCHED", to: "DELIVERED", action: "DELIVER" },
};

export async function setDeliveryStatus(fd: FormData) {
  let user;
  try { user = await writeUser("sales", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/deliveries", "error", (e as Error).message); }

  const id = int(fd, "id");
  const act = str(fd, "act");
  const step = TRANSITIONS[act];
  if (!step) back("/deliveries", "error", "Unknown delivery action.");
  const delivery = await prisma.delivery.findUnique({ where: { id } });
  if (!delivery) back("/deliveries", "error", "Delivery not found.");
  // Double-click / stale tab: the desired state is already in place.
  if (delivery.status === step.to) back("/deliveries", "ok", `${delivery.deliveryNo} is already ${label(step.to)}.`);
  if (delivery.status !== step.from)
    back("/deliveries", "error", `${delivery.deliveryNo} is ${label(delivery.status)} — refresh and try again.`);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.delivery.update({ where: { id }, data: { status: step.to } });
      await tx.auditLog.create({
        data: {
          username: user.username, module: "sales", action: step.action,
          entityType: "Delivery", entityId: delivery.id,
          detail: JSON.stringify({ deliveryNo: delivery.deliveryNo, from: step.from, to: step.to }),
        },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/deliveries", "error", (e as Error).message);
  }
  revalidatePath("/deliveries");
  back("/deliveries", "ok", `${delivery.deliveryNo} → ${label(step.to)}.`);
}

function label(status: string): string {
  return status === "DISPATCHED" ? "in transit" : status === "DELIVERED" ? "delivered" : "pending";
}
