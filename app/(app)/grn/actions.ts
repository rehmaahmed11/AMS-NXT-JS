"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, mulPaisa } from "@/lib/money";
import { parseDate, str, int } from "@/lib/helpers";
import { parseLines } from "@/lib/lines";
import { nextDocNo } from "@/lib/seq";
import { postMoney } from "@/lib/ledger";
import { allocateProportionally } from "@/lib/money";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

/**
 * Create a GRN.
 *
 * Rules enforced here:
 *  - a GRN receives and costs goods; it never pays the supplier
 *  - LANDED charges are spread across lines and capitalised into stock cost
 *  - EXPENSE charges are posted once, immediately, and never touch stock cost
 *  - supplier credit = qty x supplier rate + supplier-billed charges (the total)
 */
export async function createGrn(fd: FormData) {
  let user;
  try {
    user = await writeUser("grn");
  } catch (e) {
    back("/grn/new", "error", (e as Error).message);
  }

  const supplierId = int(fd, "supplierId");
  if (!supplierId) back("/grn/new", "error", "Choose a supplier.");

  let lines;
  try {
    lines = parseLines(fd.get("lines"));
  } catch (e) {
    back("/grn/new", "error", (e as Error).message);
  }
  if (!lines.length) back("/grn/new", "error", "Add at least one material line with quantity and rate.");

  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) back("/grn/new", "error", "Supplier not found.");
  if (!supplier!.isActive) back("/grn/new", "error", "That supplier is suspended.");

  const date = parseDate(fd.get("date"));
  const subtotal = lines.reduce((a, l) => a + l.amountPaisa, 0);

  // landed charges (capitalised) and expenses (not capitalised)
  const landedCharge = toPaisa(str(fd, "landedCharge"));
  const expenseCharge = toPaisa(str(fd, "expenseCharge"));
  const landedLabel = str(fd, "landedLabel", "Freight");
  const expenseLabel = str(fd, "expenseLabel", "Unloading");
  const expenseAccountId = int(fd, "expenseAccountId") || null;

  if (expenseCharge > 0 && !expenseAccountId)
    back("/grn/new", "error", "Pick the account to pay the expensed charge from, or set it to zero.");

  const total = subtotal + landedCharge;

  // materials must exist and be stock items
  const matIds = lines.filter((l) => l.materialId).map((l) => l.materialId!);
  const mats = await prisma.material.findMany({ where: { id: { in: matIds } } });
  const matById = new Map(mats.map((m) => [m.id, m]));
  for (const l of lines) {
    if (!l.materialId) back("/grn/new", "error", "Every GRN line must be a stock material.");
    const m = matById.get(l.materialId);
    if (!m) back("/grn/new", "error", "A selected material no longer exists.");
    if (!m!.isActive) back("/grn/new", "error", `${m!.name} is suspended.`);
  }

  // landed cost per line, remainder pushed onto the largest line so cents add up
  const landedByLine = landedCharge
    ? allocateProportionally(landedCharge, lines.map((l) => l.amountPaisa))
    : lines.map(() => 0);

  let grnId = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const grnNo = await nextDocNo(tx, "GRN", date);
      const grn = await tx.grn.create({
        data: {
          grnNo,
          date,
          supplierId,
          invoiceNo: str(fd, "invoiceNo"),
          vehicleNo: str(fd, "vehicleNo"),
          notes: str(fd, "notes"),
          subtotalPaisa: subtotal,
          landedPaisa: landedCharge,
          expensePaisa: expenseCharge,
          totalPaisa: total,
          createdBy: user.username,
        },
      });
      grnId = grn.id;

      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        const m = matById.get(l.materialId!)!;
        const landedShare = landedByLine[i];
        // Unit cost carries the landed share so FIFO issues the true cost:
        // (line landed share in paisa) spread over (quantity in whole units).
        const landedPerUnit = l.qtyMicro
          ? Math.round((landedShare * 1_000_000) / l.qtyMicro)
          : 0;
        const landedUnit = l.ratePaisa + landedPerUnit;

        const item = await tx.grnItem.create({
          data: {
            grnId: grn.id,
            materialId: m.id,
            qtyMicro: l.qtyMicro,
            unit: l.unit || m.unit,
            ratePaisa: l.ratePaisa,
            amountPaisa: l.amountPaisa,
            landedUnitPaisa: landedUnit,
          },
        });

        // one cost layer at the landed unit cost — this is what FIFO will issue
        await tx.grnAllocation.create({
          data: {
            grnId: grn.id,
            grnItemId: item.id,
            materialId: m.id,
            unit: l.unit || m.unit,
            qtyInMicro: l.qtyMicro,
            qtyRemainingMicro: l.qtyMicro,
            unitCostPaisa: landedUnit,
            createdAt: date,
          },
        });

        await tx.stockMovement.create({
          data: {
            date,
            materialId: m.id,
            qtyMicro: l.qtyMicro,
            unit: l.unit || m.unit,
            kind: "GRN",
            sourceType: "GRN",
            sourceId: grn.id,
            ratePaisa: landedUnit,
            costPaisa: mulPaisa(landedUnit, l.qtyMicro),
          },
        });
      }

      if (landedCharge > 0) {
        await tx.grnCharge.create({
          data: { grnId: grn.id, kind: "LANDED", label: landedLabel, amountPaisa: landedCharge },
        });
      }

      if (expenseCharge > 0 && expenseAccountId) {
        const charge = await tx.grnCharge.create({
          data: {
            grnId: grn.id,
            kind: "EXPENSE",
            label: expenseLabel,
            amountPaisa: expenseCharge,
            accountId: expenseAccountId,
            paidNow: true,
          },
        });
        const txId = await postMoney(tx, {
          accountId: expenseAccountId,
          date,
          amountPaisa: expenseCharge,
          direction: "OUT",
          partyType: "SUPPLIER",
          partyId: supplierId,
          sourceType: "GRN_EXPENSE",
          sourceId: grn.id,
          reference: grnNo,
          notes: `${expenseLabel} — expensed at receipt, not capitalised`,
          createdBy: user.username,
        });
        await tx.grnCharge.update({ where: { id: charge.id }, data: { txId } });
      }

      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "grn",
          action: "CREATE",
          entityType: "Grn",
          entityId: grn.id,
          detail: JSON.stringify({ grnNo, subtotal, landedCharge, expenseCharge, total }),
        },
      });
    });
  } catch (e) {
    back("/grn/new", "error", (e as Error).message);
  }

  revalidatePath("/grn");
  revalidatePath("/stock");
  back(`/grn/${grnId}`, "ok", "GRN received and stock updated.");
}

/** Void a GRN: reverses stock exactly once and keeps the identity intact. */
export async function voidGrn(fd: FormData) {
  let user;
  try {
    user = await writeUser("grn");
  } catch (e) {
    back("/grn", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const grn = await prisma.grn.findUnique({ where: { id }, include: { items: true } });
  if (!grn) back("/grn", "error", "GRN not found.");
  if (grn!.isVoid) back(`/grn/${id}`, "error", "That GRN is already void.");

  // refuse if any of the received stock has already been sold
  const layers = await prisma.grnAllocation.findMany({ where: { grnId: id } });
  const consumed = layers.filter((l) => l.qtyRemainingMicro < l.qtyInMicro);
  if (consumed.length) {
    back(
      `/grn/${id}`,
      "error",
      "Part of this GRN has already been issued to sales. Reverse those sales first."
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const item of grn!.items) {
        await tx.stockMovement.create({
          data: {
            date: new Date(),
            materialId: item.materialId,
            qtyMicro: -item.qtyMicro,
            unit: item.unit,
            kind: "VOID_RESTORE",
            sourceType: "GRN_VOID",
            sourceId: id,
            ratePaisa: item.landedUnitPaisa,
            costPaisa: -mulPaisa(item.landedUnitPaisa, item.qtyMicro),
            notes: `Void of ${grn!.grnNo}`,
          },
        });
      }
      await tx.grnAllocation.updateMany({ where: { grnId: id }, data: { qtyRemainingMicro: 0 } });

      // reverse the expensed charge posting if there was one
      const charges = await tx.grnCharge.findMany({ where: { grnId: id, kind: "EXPENSE" } });
      for (const c of charges) {
        if (c.txId) {
          const t = await tx.accountTransaction.findUnique({ where: { id: c.txId } });
          if (t && !t.isVoid) {
            await tx.accountTransaction.update({ where: { id: t.id }, data: { isVoid: true, voidedAt: new Date() } });
          }
        }
      }

      await tx.grn.update({ where: { id }, data: { isVoid: true, voidedAt: new Date() } });
      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "grn",
          action: "VOID",
          entityType: "Grn",
          entityId: id,
          detail: JSON.stringify({ grnNo: grn!.grnNo }),
        },
      });
    });
  } catch (e) {
    back(`/grn/${id}`, "error", (e as Error).message);
  }

  revalidatePath("/grn");
  revalidatePath("/stock");
  back(`/grn/${id}`, "ok", "GRN voided; stock and expense reversed.");
}

/** Pay a supplier against an open GRN obligation. */
export async function paySupplier(fd: FormData) {
  let user;
  try {
    user = await writeUser("payments");
  } catch (e) {
    back("/grn/payables", "error", (e as Error).message);
  }

  const supplierId = int(fd, "supplierId");
  const accountId = int(fd, "accountId");
  const amount = toPaisa(str(fd, "amount"));
  const grnId = int(fd, "grnId") || null;
  if (!supplierId || !accountId) back("/grn/payables", "error", "Supplier and account are required.");
  if (amount <= 0) back("/grn/payables", "error", "Enter an amount greater than zero.");

  const date = parseDate(fd.get("date"));
  try {
    await prisma.$transaction(async (tx) => {
      const p = await tx.supplierPayment.create({
        data: {
          supplierId,
          grnId,
          date,
          amountPaisa: amount,
          method: str(fd, "method", "CASH"),
          accountId,
          reference: str(fd, "reference"),
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });
      const txId = await postMoney(tx, {
        accountId,
        date,
        amountPaisa: amount,
        direction: "OUT",
        partyType: "SUPPLIER",
        partyId: supplierId,
        sourceType: "SUPPLIER_PAYMENT",
        sourceId: p.id,
        reference: str(fd, "reference"),
        notes: str(fd, "notes"),
        createdBy: user.username,
      });
      await tx.supplierPayment.update({ where: { id: p.id }, data: { txId } });
      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "payments",
          action: "SUPPLIER_PAYMENT",
          entityType: "SupplierPayment",
          entityId: p.id,
          detail: JSON.stringify({ supplierId, amount, grnId }),
        },
      });
    });
  } catch (e) {
    back("/grn/payables", "error", (e as Error).message);
  }
  revalidatePath("/grn/payables");
  back("/grn/payables", "ok", "Supplier payment recorded.");
}

export async function voidSupplierPayment(fd: FormData) {
  let user;
  try {
    user = await writeUser("payments");
  } catch (e) {
    back("/grn/payables", "error", (e as Error).message);
  }
  const id = int(fd, "id");
  const p = await prisma.supplierPayment.findUnique({ where: { id } });
  if (!p) back("/grn/payables", "error", "Payment not found.");
  if (p!.isVoid) back("/grn/payables", "error", "Already void.");

  try {
    await prisma.$transaction(async (tx) => {
      await tx.supplierPayment.update({ where: { id }, data: { isVoid: true } });
      if (p!.txId) await tx.accountTransaction.update({ where: { id: p!.txId }, data: { isVoid: true, voidedAt: new Date() } });
      await tx.auditLog.create({
        data: { username: user.username, module: "payments", action: "VOID", entityType: "SupplierPayment", entityId: id, detail: "{}" },
      });
    });
  } catch (e) {
    back("/grn/payables", "error", (e as Error).message);
  }
  revalidatePath("/grn/payables");
  back("/grn/payables", "ok", "Payment voided.");
}
