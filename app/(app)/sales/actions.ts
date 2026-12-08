"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, mulPaisa, allocateProportionally } from "@/lib/money";
import { parseDate, str, int, bool } from "@/lib/helpers";
import { parseLines } from "@/lib/lines";
import { nextDocNo } from "@/lib/seq";
import { postMoney } from "@/lib/ledger";
import { consumeFifo, restoreStock } from "@/lib/stock";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

const SALE_CATEGORIES = ["CASH", "CREDIT", "OPEN_KHATA", "BOOKING", "MIXED"] as const;

/**
 * Create a direct sale.
 *
 * Five categories share one posting model:
 *  - CASH        paid in full now
 *  - CREDIT      on account for a registered client
 *  - OPEN_KHATA  informal client, name only, still tracked
 *  - BOOKING     draws down a booking's allocated quantity
 *  - MIXED       part cash, part credit
 *
 * Stock leaves at FIFO landed cost. Revenue is the billed total, never the same
 * as cash received. A booking advance is not revenue and does not move stock.
 */
export async function createSale(fd: FormData) {
  let user;
  try {
    user = await writeUser("sales");
  } catch (e) {
    back("/sales/new", "error", (e as Error).message);
  }

  const category = str(fd, "category", "CASH");
  if (!SALE_CATEGORIES.includes(category as (typeof SALE_CATEGORIES)[number]))
    back("/sales/new", "error", "Choose a valid sale category.");

  let lines;
  try {
    lines = parseLines(fd.get("lines"));
  } catch (e) {
    back("/sales/new", "error", (e as Error).message);
  }
  if (!lines.length) back("/sales/new", "error", "Add at least one item line.");

  const stockLines = lines.filter((l) => !l.isService);
  const serviceLines = lines.filter((l) => l.isService);
  if (!stockLines.length) back("/sales/new", "error", "A sale needs at least one stock material.");

  const clientId = int(fd, "clientId") || null;
  const clientNameRaw = str(fd, "clientName");
  let clientName = clientNameRaw;

  if ((category === "CREDIT" || category === "BOOKING") && !clientId)
    back("/sales/new", "error", "A credit or booking sale must be on a registered client.");

  if (clientId) {
    const c = await prisma.client.findUnique({ where: { id: clientId } });
    if (!c) back("/sales/new", "error", "Client not found.");
    if (!c!.isActive) back("/sales/new", "error", "That client is suspended.");
    clientName = c!.name;
  }
  if (!clientId && !clientName) back("/sales/new", "error", "Enter a client name for this sale.");

  const date = parseDate(fd.get("date"));
  const subtotal = lines.reduce((a, l) => a + l.amountPaisa, 0);
  const discount = Math.min(toPaisa(str(fd, "discount")), subtotal);
  const freight = toPaisa(str(fd, "freight"));
  const total = subtotal - discount + freight;

  let paidNow = toPaisa(str(fd, "paidNow"));
  if (category === "CASH") paidNow = total;
  if (category === "CREDIT") paidNow = 0;
  if (paidNow < 0) paidNow = 0;
  if (paidNow > total) back("/sales/new", "error", "Paid now cannot be more than the bill total.");

  const due = total - paidNow;
  if (due > 0 && !clientId) {
    // open khata walk-ins can carry a balance only on a registered client record
    const khata = await prisma.client.findFirst({ where: { isOpenKhata: true, isActive: true } });
    if (!khata) back("/sales/new", "error", "Unpaid bills need a registered client. Register the client first.");
  }

  const accountId = int(fd, "accountId") || null;
  if (paidNow > 0 && !accountId) back("/sales/new", "error", "Pick the account receiving the payment.");

  const bookingId = int(fd, "bookingId") || null;
  if (category === "BOOKING" && !bookingId) back("/sales/new", "error", "Choose the booking being delivered.");

  // pre-flight stock check — refuse to invent stock
  const mats = await prisma.material.findMany({ where: { id: { in: stockLines.map((l) => l.materialId!) } } });
  const matById = new Map(mats.map((m) => [m.id, m]));
  const allowNegative = (await prisma.settings.findUnique({ where: { id: 1 } }))?.allowNegativeStock ?? false;

  if (!allowNegative) {
    const byKey = new Map<string, number>();
    for (const l of stockLines) {
      const m = matById.get(l.materialId!);
      if (!m) back("/sales/new", "error", "A selected material no longer exists.");
      if (m!.isBagConvertible && l.unit === "BAGS") {
        // also check the KG-equivalent layer pool
      }
      const k = `${l.materialId}`;
      byKey.set(k, (byKey.get(k) ?? 0) + l.qtyMicro);
    }
    const moves = await prisma.stockMovement.findMany({
      where: { materialId: { in: [...byKey.keys()].map(Number) } },
      select: { materialId: true, qtyMicro: true },
    });
    const onHand = new Map<number, number>();
    for (const mv of moves) onHand.set(mv.materialId, (onHand.get(mv.materialId) ?? 0) + mv.qtyMicro);

    for (const [k, need] of byKey) {
      const id = Number(k);
      const have = onHand.get(id) ?? 0;
      if (need > have) {
        const m = matById.get(id);
        back(
          "/sales/new",
          "error",
          `Not enough ${m?.name ?? "stock"}: need ${need / 1e6}, only ${have / 1e6} on hand. Receive a GRN or enable negative stock.`
        );
      }
    }
  }

  let saleId = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const billNo = await nextDocNo(tx, "SALE", date);

      const sale = await tx.directSale.create({
        data: {
          billNo,
          date,
          category,
          clientId,
          clientName,
          clientPhone: str(fd, "clientPhone"),
          subtotalPaisa: subtotal,
          discountPaisa: discount,
          freightPaisa: freight,
          totalPaisa: total,
          paidNowPaisa: paidNow,
          duePaisa: due,
          deliveryPersonId: int(fd, "deliveryPersonId") || null,
          bookingId,
          vehicleNo: str(fd, "vehicleNo"),
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });
      saleId = sale.id;

      let cost = 0;
      for (const l of lines) {
        let lineCost = 0;
        if (!l.isService) {
          const m = matById.get(l.materialId!)!;
          const res = await consumeFifo(tx, {
            materialId: m.id,
            qtyMicro: l.qtyMicro,
            unit: l.unit,
            kgPerBag: m.kgPerBag,
            date,
            kind: "SALE",
            sourceType: "SALE",
            sourceId: sale.id,
            allowShortfall: allowNegative,
          });
          lineCost = res.costPaisa;
          cost += lineCost;

          // draw down the booking allocation when this sale is a delivery
          if (bookingId) {
            const bItem = await tx.bookingItem.findFirst({
              where: { bookingId, materialId: m.id },
            });
            if (bItem) {
              await tx.bookingAllocation.create({
                data: {
                  bookingId,
                  bookingItemId: bItem.id,
                  saleId: sale.id,
                  materialId: m.id,
                  qtyMicro: l.qtyMicro,
                  costPaisa: lineCost,
                },
              });
              await tx.bookingItem.update({
                where: { id: bItem.id },
                data: { allocatedMicro: { increment: l.qtyMicro } },
              });
            }
          }
        }

        await tx.directSaleItem.create({
          data: {
            saleId: sale.id,
            materialId: l.materialId ?? 0,
            qtyMicro: l.qtyMicro,
            unit: l.isService ? "SERVICE" : l.unit,
            ratePaisa: l.ratePaisa,
            amountPaisa: l.amountPaisa,
            costPaisa: lineCost,
          },
        });
      }

      await tx.directSale.update({ where: { id: sale.id }, data: { costPaisa: cost } });

      // discount is posted as a reduction of revenue only; nothing to post to cash
      if (paidNow > 0 && accountId) {
        const txId = await postMoney(tx, {
          accountId,
          date,
          amountPaisa: paidNow,
          direction: "IN",
          partyType: clientId ? "CLIENT" : "OTHER",
          partyId: clientId,
          sourceType: "SALE",
          sourceId: sale.id,
          reference: billNo,
          notes: category === "MIXED" ? "Part payment on a mixed bill" : "Sale receipt",
          createdBy: user.username,
        });
        void txId;
      }

      if (bookingId) {
        await refreshBookingStatus(tx, bookingId);
      }

      const dpId = int(fd, "deliveryPersonId") || null;
      if (dpId && freight > 0) {
        await tx.saleDeliveryPerson.create({
          data: { saleId: sale.id, deliveryPersonId: dpId, freightPaisa: freight },
        });
      }

      await tx.pendingBill.create({
        data: {
          entrySeq: (await tx.pendingBill.count()) + 1,
          billKind: "SALE",
          sourceModule: "sales",
          sourceTable: "direct_sale",
          sourceId: sale.id,
          sourceBillNo: billNo,
          transactionType: category,
          amountPaisa: total,
          status: "PENDING",
        },
      });

      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "sales",
          action: "CREATE",
          entityType: "DirectSale",
          entityId: sale.id,
          detail: JSON.stringify({ billNo, category, total, due, cost }),
        },
      });
    });
  } catch (e) {
    back("/sales/new", "error", (e as Error).message);
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  back(`/sales/${saleId}`, "ok", "Sale posted.");
}

async function refreshBookingStatus(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  bookingId: number
) {
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    include: { items: true, allocations: true },
  });
  if (!booking) return;

  const allocated = booking.allocations.reduce((a, b) => a + b.qtyMicro, 0);
  const required = booking.items.reduce((a, b) => a + b.qtyMicro, 0);
  const deliveredValue = booking.allocations.reduce((a, b) => a + b.costPaisa, 0);

  let status = booking.status;
  if (allocated >= required && required > 0) status = "CLOSED";
  else if (allocated > 0) status = "PARTIAL";

  await tx.booking.update({
    where: { id: bookingId },
    data: { status, deliveredPaisa: deliveredValue },
  });
}

/** Void a sale: reverses stock and money exactly once, keeps the bill record. */
export async function voidSale(fd: FormData) {
  let user;
  try {
    user = await writeUser("sales");
  } catch (e) {
    back("/sales", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const sale = await prisma.directSale.findUnique({ where: { id }, include: { items: true } });
  if (!sale) back("/sales", "error", "Sale not found.");
  if (sale!.isVoid) back(`/sales/${id}`, "error", "That sale is already void.");
  if (sale!.bookingId) {
    back(`/sales/${id}`, "error", "This bill delivered a booking. Revert it from the booking screen instead.");
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const item of sale!.items) {
        if (item.unit === "SERVICE" || !item.materialId) continue;
        await restoreStock(tx, {
          materialId: item.materialId,
          qtyMicro: item.qtyMicro,
          unit: item.unit,
          costPaisa: item.costPaisa,
          date: new Date(),
          kind: "VOID_RESTORE",
          sourceType: "SALE_VOID",
          sourceId: id,
          notes: `Void of ${sale!.billNo}`,
        });
      }
      const posts = await tx.accountTransaction.findMany({
        where: { sourceType: "SALE", sourceId: id, isVoid: false },
      });
      for (const p of posts) {
        await tx.accountTransaction.update({ where: { id: p.id }, data: { isVoid: true, voidedAt: new Date() } });
      }
      await tx.directSale.update({ where: { id }, data: { isVoid: true, voidedAt: new Date() } });
      await tx.pendingBill.updateMany({ where: { sourceId: id, sourceModule: "sales" }, data: { status: "ARCHIVED" } });
      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "sales",
          action: "VOID",
          entityType: "DirectSale",
          entityId: id,
          detail: JSON.stringify({ billNo: sale!.billNo, total: sale!.totalPaisa }),
        },
      });
    });
  } catch (e) {
    back(`/sales/${id}`, "error", (e as Error).message);
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  back(`/sales/${id}`, "ok", "Sale voided; stock restored and money reversed.");
}

/** Take an additional payment against a credit bill. */
export async function receiveOnSale(fd: FormData) {
  let user;
  try {
    user = await writeUser("payments");
  } catch (e) {
    back("/sales", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  const sale = await prisma.directSale.findUnique({ where: { id } });
  if (!sale) back("/sales", "error", "Sale not found.");
  if (sale!.isVoid) back(`/sales/${id}`, "error", "That bill is void.");
  if (amount <= 0) back(`/sales/${id}`, "error", "Enter an amount greater than zero.");
  if (amount > sale!.duePaisa) back(`/sales/${id}`, "error", `Only ${(sale!.duePaisa / 100).toFixed(2)} is outstanding on this bill.`);
  if (!accountId) back(`/sales/${id}`, "error", "Pick the receiving account.");

  try {
    await prisma.$transaction(async (tx) => {
      await postMoney(tx, {
        accountId,
        date: parseDate(fd.get("date")),
        amountPaisa: amount,
        direction: "IN",
        partyType: sale!.clientId ? "CLIENT" : "OTHER",
        partyId: sale!.clientId,
        sourceType: "SALE",
        sourceId: id,
        reference: sale!.billNo,
        notes: str(fd, "notes") || "Payment against bill",
        createdBy: user.username,
      });
      await tx.directSale.update({
        where: { id },
        data: { paidNowPaisa: { increment: amount }, duePaisa: { decrement: amount } },
      });
      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "payments",
          action: "RECEIPT",
          entityType: "DirectSale",
          entityId: id,
          detail: JSON.stringify({ amount }),
        },
      });
    });
  } catch (e) {
    back(`/sales/${id}`, "error", (e as Error).message);
  }
  revalidatePath(`/sales/${id}`);
  back(`/sales/${id}`, "ok", "Payment received.");
}

/** Save a work-in-progress sale so the counter can resume it later. */
export async function saveDraft(fd: FormData) {
  let user;
  try {
    user = await writeUser("sales");
  } catch (e) {
    back("/sales/new", "error", (e as Error).message);
  }
  const key = str(fd, "draftKey") || `draft-${Date.now()}`;
  const payload = str(fd, "lines", "[]");
  await prisma.directSaleDraft.upsert({
    where: { key },
    create: { key, payload, createdBy: user.username },
    update: { payload },
  });
  back("/sales", "ok", "Draft saved.");
}

export async function deleteDraft(fd: FormData) {
  try { await writeUser("sales"); } catch (e) { back("/sales", "error", (e as Error).message); }
  await prisma.directSaleDraft.delete({ where: { id: int(fd, "id") } }).catch(() => {});
  revalidatePath("/sales");
  back("/sales", "ok", "Draft discarded.");
}
