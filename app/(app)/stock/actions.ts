"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, mulPaisa } from "@/lib/money";
import { toMicro } from "@/lib/units";
import { parseDate, str, int, isNextRedirect } from "@/lib/helpers";
import { consumeFifo, receiveStock } from "@/lib/stock";

function back(p: string, k: "ok" | "error", m: string): never {
  redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);
}

/** Physical count adjustment. Reason is mandatory so the variance is explainable. */
export async function createAdjustment(fd: FormData) {
  let user;
  try { user = await writeUser("stock", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/stock/adjustments", "error", (e as Error).message); }

  const materialId = int(fd, "materialId");
  const qtyMicro = toMicro(str(fd, "qty"));
  const direction = str(fd, "direction", "IN");
  const reason = str(fd, "reason");
  if (!materialId) back("/stock/adjustments", "error", "Pick a material.");
  if (qtyMicro <= 0) back("/stock/adjustments", "error", "Enter a positive quantity.");
  if (!reason) back("/stock/adjustments", "error", "A reason is required for every adjustment.");

  const m = await prisma.material.findUnique({ where: { id: materialId } });
  if (!m) back("/stock/adjustments", "error", "Material not found.");
  if (!m!.isActive || m!.isService) back("/stock/adjustments", "error", "Choose an active stock material.");
  const unit = str(fd, "unit", m!.unit);
  if (unit !== m!.unit && !(m!.isBagConvertible && [unit, m!.unit].every((value) => ["KG", "BAGS"].includes(value))))
    back("/stock/adjustments", "error", `${m!.name} must use ${m!.unit} or its configured bag/weight conversion.`);

  const signed = direction === "OUT" ? -Math.abs(qtyMicro) : Math.abs(qtyMicro);
  const date = parseDate(fd.get("date"));
  const unitCost = Math.max(0, toPaisa(str(fd, "rate")) || m!.defaultRatePaisa);

  try {
    await prisma.$transaction(async (tx) => {
      const adj = await tx.stockAdjustment.create({
        data: {
          date,
          materialId,
          qtyMicro: signed,
          unit,
          reason,
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });

      if (signed > 0) {
        await receiveStock(tx, {
          materialId,
          qtyMicro: signed,
          unit,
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
          unit,
          kgPerBag: m!.kgPerBag,
          date,
          kind: "ADJUST",
          sourceType: "ADJUSTMENT",
          sourceId: adj.id,
          allowShortfall: false,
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
    if (isNextRedirect(e)) throw e;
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
  try { user = await writeUser("stock", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/stock/conversion", "error", (e as Error).message); }

  const materialId = int(fd, "materialId");
  const bags = toMicro(str(fd, "bags"));
  const date = parseDate(fd.get("date"));
  if (!materialId) back("/stock/conversion", "error", "Pick a cement material.");
  if (bags <= 0) back("/stock/conversion", "error", "Enter a positive number of bags to open.");

  const m = await prisma.material.findUnique({ where: { id: materialId } });
  if (!m) back("/stock/conversion", "error", "Material not found.");
  if (!m!.isBagConvertible) back("/stock/conversion", "error", `${m!.name} is not bag-convertible.`);
  if (!m!.kgPerBag) back("/stock/conversion", "error", "Material has no kg-per-bag factor.");
  if (!m!.sourceMaterialId) back("/stock/conversion", "error", "Link an open-cement output material on the material master before converting.");
  const output = await prisma.material.findUnique({ where: { id: m!.sourceMaterialId } });
  if (!output || !output.isActive || output.isService || output.unit !== "KG")
    back("/stock/conversion", "error", "The linked open-cement output is not an active KG stock material.");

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
        allowShortfall: false,
      });

      const costIn = out.costPaisa;
      const unitCostKg = kg ? Math.round((costIn * 1_000_000) / kg) : 0;
      const costAdjustment = costIn - mulPaisa(unitCostKg, kg);

      const conv = await tx.cementConversion.create({
        data: {
          date,
          materialId,
          outputMaterialId: output.id,
          bagsInMicro: bags,
          kgOutMicro: kg,
          costInPaisa: costIn,
          costOutPaisa: costIn, // conservation by construction
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });

      // Bring the same value back on the explicitly linked open-cement material.
      // The integer residual lives on the layer, so no paisa is created or lost.
      const costOut = await receiveStock(tx, {
        materialId: output.id,
        qtyMicro: kg,
        unit: "KG",
        unitCostPaisa: unitCostKg,
        costAdjustmentPaisa: costAdjustment,
        date,
        kind: "CONVERT_IN",
        sourceType: "CONVERSION",
        sourceId: conv.id,
        notes: `Opened from ${m!.name}`,
      });
      if (costOut !== costIn) {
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
    if (isNextRedirect(e)) throw e;
    back("/stock/conversion", "error", (e as Error).message);
  }
  revalidatePath("/stock");
  back("/stock/conversion", "ok", "Bags converted to open cement with cost conserved.");
}
