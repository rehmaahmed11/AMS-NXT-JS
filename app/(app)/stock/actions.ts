"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, mulPaisa } from "@/lib/money";
import { toMicro } from "@/lib/units";
import { parseDate, str, int } from "@/lib/helpers";
import { consumeFifo, receiveStock } from "@/lib/stock";

function back(p: string, k: "ok" | "error", m: string): never {
  redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);
}

/** Physical count adjustment. Reason is mandatory so the variance is explainable. */
export async function createAdjustment(fd: FormData) {
  let user;
  try { user = await writeUser("stock"); }
  catch (e) { back("/stock/adjustments", "error", (e as Error).message); }

  const materialId = int(fd, "materialId");
  const qtyMicro = toMicro(str(fd, "qty"));
  const direction = str(fd, "direction", "IN");
  const reason = str(fd, "reason");
  if (!materialId) back("/stock/adjustments", "error", "Pick a material.");
  if (!qtyMicro) back("/stock/adjustments", "error", "Enter a non-zero quantity.");
  if (!reason) back("/stock/adjustments", "error", "A reason is required for every adjustment.");

  const m = await prisma.material.findUnique({ where: { id: materialId } });
  if (!m) back("/stock/adjustments", "error", "Material not found.");

  const signed = direction === "OUT" ? -Math.abs(qtyMicro) : Math.abs(qtyMicro);
  const date = parseDate(fd.get("date"));
  const unitCost = toPaisa(str(fd, "rate")) || m!.defaultRatePaisa;

  try {
    await prisma.$transaction(async (tx) => {
      const adj = await tx.stockAdjustment.create({
        data: {
          date,
          materialId,
          qtyMicro: signed,
          unit: str(fd, "unit", m!.unit),
          reason,
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });

      if (signed > 0) {
        await receiveStock(tx, {
          materialId,
          qtyMicro: signed,
          unit: str(fd, "unit", m!.unit),
          unitCostPaisa: unitCost,
          date,
          kind: "ADJUST",
          sourceType: "ADJUSTMENT",
          sourceId: adj.id,
          notes: reason,
        });
      } else {
        await consumeFifo(tx, {
          materialId,
          qtyMicro: -signed,
          unit: str(fd, "unit", m!.unit),
          kgPerBag: m!.kgPerBag,
          date,
          kind: "ADJUST",
          sourceType: "ADJUSTMENT",
          sourceId: adj.id,
          allowShortfall: true,
        });
      }

      await tx.auditLog.create({
        data: {
          username: user.username, module: "stock", action: "ADJUST",
          entityType: "StockAdjustment", entityId: adj.id,
          detail: JSON.stringify({ materialId, qty: signed, reason }),
        },
      });
    });
  } catch (e) {
    back("/stock/adjustments", "error", (e as Error).message);
  }
  revalidatePath("/stock");
  back("/stock/adjustments", "ok", "Adjustment posted.");
}

/**
 * Cement bag -> open cement conversion.
 *
 * Bags are consumed as stock and the same physical material returns as KG.
 * Cost in must equal cost out: the conversion moves value, it never creates it.
 */
export async function convertBagsToKg(fd: FormData) {
  let user;
  try { user = await writeUser("stock"); }
  catch (e) { back("/stock/conversion", "error", (e as Error).message); }

  const materialId = int(fd, "materialId");
  const bags = toMicro(str(fd, "bags"));
  const date = parseDate(fd.get("date"));
  if (!materialId) back("/stock/conversion", "error", "Pick a cement material.");
  if (!bags) back("/stock/conversion", "error", "Enter the number of bags to open.");

  const m = await prisma.material.findUnique({ where: { id: materialId } });
  if (!m) back("/stock/conversion", "error", "Material not found.");
  if (!m!.isBagConvertible) back("/stock/conversion", "error", `${m!.name} is not bag-convertible.`);
  if (!m!.kgPerBag) back("/stock/conversion", "error", "Material has no kg-per-bag factor.");

  const kg = Math.round((bags * m!.kgPerBag * 1_000_000) / 1_000_000);

  try {
    await prisma.$transaction(async (tx) => {
      // take the bags out at FIFO cost
      const out = await consumeFifo(tx, {
        materialId,
        qtyMicro: bags,
        unit: "BAGS",
        kgPerBag: m!.kgPerBag,
        date,
        kind: "CONVERT_OUT",
        sourceType: "CONVERSION",
      });
      if (out.shortfallMicro > 0) throw new Error("Not enough bags in stock to convert.");

      const costIn = out.costPaisa;
      const unitCostKg = kg ? Math.round((costIn * 1_000_000) / kg) : 0;

      const conv = await tx.cementConversion.create({
        data: {
          date,
          materialId,
          bagsInMicro: bags,
          kgOutMicro: kg,
          costInPaisa: costIn,
          costOutPaisa: costIn, // conservation by construction
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });

      // bring the same value back as KG
      await receiveStock(tx, {
        materialId,
        qtyMicro: kg,
        unit: "KG",
        unitCostPaisa: unitCostKg,
        date,
        kind: "CONVERT_IN",
        sourceType: "CONVERSION",
        sourceId: conv.id,
        notes: "Opened from bags",
      });

      // the KG layer created by receiveStock is a plain layer; link it to the conversion
      await tx.cementConversionLayer.create({
        data: {
          conversionId: conv.id,
          materialId,
          qtyRemainingMicro: kg,
          unit: "KG",
          unitCostPaisa: unitCostKg,
          createdAt: date,
        },
      });

      // sanity: value must not change
      const costOut = mulPaisa(unitCostKg, kg);
      if (Math.abs(costOut - costIn) > 1) {
        throw new Error(`Cost was not conserved (${costIn} vs ${costOut}). Conversion aborted.`);
      }

      await tx.auditLog.create({
        data: {
          username: user.username, module: "stock", action: "CONVERT",
          entityType: "CementConversion", entityId: conv.id,
          detail: JSON.stringify({ bags, kg, costIn, costOut }),
        },
      });
    });
  } catch (e) {
    back("/stock/conversion", "error", (e as Error).message);
  }
  revalidatePath("/stock");
  back("/stock/conversion", "ok", "Bags converted to open cement with cost conserved.");
}
