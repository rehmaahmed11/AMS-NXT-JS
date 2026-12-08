import { Prisma } from "@prisma/client";
import { MICRO } from "./units";
import { mulPaisa, rateFromAmount } from "./money";

/**
 * FIFO layered costing.
 *
 * Every receipt creates a layer that stores its own quantity, unit and landed
 * unit cost. Every issue consumes layers oldest-first and returns the exact cost
 * of what it took.
 *
 * Cement is the one material where BAGS and KG describe the same physical stock.
 * When a layer is held in a different unit from the issue, the layer is treated
 * as a single pool measured in its own micro-units: we consume a proportional
 * slice of the layer and cost it from the layer's own total value. That keeps
 * cost conserved exactly instead of drifting through per-unit rounding.
 */

/** Convert a quantity in `from` into `to` for a bag/weight-convertible material. */
export function convertQty(qty: number, from: string, to: string, kgPerBag: number): number {
  if (from === to) return qty;
  if (!kgPerBag) return 0;
  if (from === "BAGS" && to === "KG") return Math.round((qty * kgPerBag * MICRO) / MICRO);
  if (from === "KG" && to === "BAGS") return Math.round((qty / kgPerBag) * MICRO);
  // weight families that are not bag-convertible stay separate dimensions
  return 0;
}

export function layerQtyIn(layer: { qtyRemainingMicro: number; unit: string }, targetUnit: string, kgPerBag: number): number {
  return convertQty(layer.qtyRemainingMicro, layer.unit, targetUnit, kgPerBag);
}

export function layerUnitCostIn(layer: { unitCostPaisa: number; unit: string }, targetUnit: string, kgPerBag: number): number {
  if (layer.unit === targetUnit) return layer.unitCostPaisa;
  if (!kgPerBag) return 0;
  if (layer.unit === "BAGS" && targetUnit === "KG") return Math.round(layer.unitCostPaisa / kgPerBag);
  if (layer.unit === "KG" && targetUnit === "BAGS") return layer.unitCostPaisa * kgPerBag;
  return 0;
}

export async function receiveStock(
  tx: Prisma.TransactionClient,
  args: {
    materialId: number;
    qtyMicro: number;
    unit: string;
    unitCostPaisa: number;
    date: Date;
    kind: string;
    sourceType: string;
    sourceId?: number | null;
    notes?: string;
    grnId?: number | null;
    grnItemId?: number | null;
  }
) {
  const qty = Math.abs(Math.trunc(args.qtyMicro));
  const amountPaisa = mulPaisa(args.unitCostPaisa, qty);

  await tx.stockMovement.create({
    data: {
      date: args.date,
      materialId: args.materialId,
      qtyMicro: qty,
      unit: args.unit,
      kind: args.kind,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      ratePaisa: args.unitCostPaisa,
      costPaisa: amountPaisa,
      notes: args.notes ?? "",
    },
  });

  // every receipt is a cost layer, whether it came from a GRN, a return,
  // an adjustment or a conversion
  await tx.grnAllocation.create({
    data: {
      grnId: args.grnId ?? 0,
      grnItemId: args.grnItemId ?? 0,
      materialId: args.materialId,
      unit: args.unit,
      qtyInMicro: qty,
      qtyRemainingMicro: qty,
      unitCostPaisa: args.unitCostPaisa,
      createdAt: args.date,
    },
  });

  return amountPaisa;
}

export type ConsumeResult = {
  costPaisa: number;
  consumed: { layerId: number; qtyMicro: number; costPaisa: number }[];
  shortfallMicro: number;
};

/** Consume stock oldest-first. A shortfall is reported, never silently invented. */
export async function consumeFifo(
  tx: Prisma.TransactionClient,
  args: {
    materialId: number;
    qtyMicro: number;
    unit: string;
    kgPerBag: number;
    date: Date;
    kind: string;
    sourceType: string;
    sourceId?: number | null;
    allowShortfall?: boolean;
  }
): Promise<ConsumeResult> {
  const layers = await tx.grnAllocation.findMany({
    where: { materialId: args.materialId, qtyRemainingMicro: { gt: 0 } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  let need = Math.abs(Math.trunc(args.qtyMicro));
  const consumed: ConsumeResult["consumed"] = [];
  let cost = 0;

  for (const layer of layers) {
    if (need <= 0) break;

    // how much of this layer exists in the unit being issued?
    const availInIssueUnit = layerQtyIn(
      { qtyRemainingMicro: layer.qtyRemainingMicro, unit: layer.unit },
      args.unit,
      args.kgPerBag
    );
    if (availInIssueUnit <= 0) continue;

    const takeInIssueUnit = Math.min(need, availInIssueUnit);

    // proportional slice of the layer, measured in the layer's own unit
    // — this keeps the value taken exactly proportional to the quantity taken
    const fraction = takeInIssueUnit / availInIssueUnit;
    let takeInLayerUnit = Math.round(layer.qtyRemainingMicro * fraction);
    if (fraction >= 1) takeInLayerUnit = layer.qtyRemainingMicro;
    if (takeInLayerUnit <= 0) takeInLayerUnit = Math.min(layer.qtyRemainingMicro, 1);

    // value of that slice, from the layer's own cost basis:
    // (paisa per unit) x (whole units in the layer) x (fraction taken)
    const partCost = Math.round(
      (layer.unitCostPaisa * layer.qtyRemainingMicro * fraction) / MICRO
    );

    await tx.grnAllocation.update({
      where: { id: layer.id },
      data: { qtyRemainingMicro: { decrement: takeInLayerUnit } },
    });

    consumed.push({ layerId: layer.id, qtyMicro: takeInLayerUnit, costPaisa: partCost });
    cost += partCost;
    need -= takeInIssueUnit;
    if (need < 0) need = 0;
  }

  const issueRate = args.qtyMicro ? rateFromAmount(cost, Math.abs(args.qtyMicro)) : 0;
  await tx.stockMovement.create({
    data: {
      date: args.date,
      materialId: args.materialId,
      qtyMicro: -Math.abs(Math.trunc(args.qtyMicro)),
      unit: args.unit,
      kind: args.kind,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      ratePaisa: issueRate,
      costPaisa: cost,
      notes: need > 0 ? `short by ${(need / MICRO).toFixed(6)} ${args.unit}` : "",
    },
  });

  return { costPaisa: cost, consumed, shortfallMicro: need };
}

/** Put stock back as a fresh layer at a known total cost (returns, void restores). */
export async function restoreStock(
  tx: Prisma.TransactionClient,
  args: {
    materialId: number;
    qtyMicro: number;
    unit: string;
    costPaisa: number;
    date: Date;
    kind: string;
    sourceType: string;
    sourceId?: number | null;
    notes?: string;
  }
) {
  const qty = Math.abs(Math.trunc(args.qtyMicro));
  const unitCost = qty ? rateFromAmount(Math.abs(args.costPaisa), qty) : 0;
  const safeUnitCost = Number.isFinite(unitCost) ? Math.max(0, unitCost) : 0;

  await tx.stockMovement.create({
    data: {
      date: args.date,
      materialId: args.materialId,
      qtyMicro: qty,
      unit: args.unit,
      kind: args.kind,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      ratePaisa: safeUnitCost,
      costPaisa: Math.abs(args.costPaisa),
      notes: args.notes ?? "",
    },
  });

  await tx.grnAllocation.create({
    data: {
      grnId: 0,
      grnItemId: 0,
      materialId: args.materialId,
      unit: args.unit,
      qtyInMicro: qty,
      qtyRemainingMicro: qty,
      unitCostPaisa: safeUnitCost,
      createdAt: args.date,
    },
  });
}

/** Stock on hand per material, expressed separately per unit. */
export async function stockOnHand(materialId?: number) {
  const { prisma } = await import("./db");
  const movements = await prisma.stockMovement.findMany({
    where: materialId ? { materialId } : undefined,
    select: { materialId: true, unit: true, qtyMicro: true },
  });
  const map = new Map<string, { materialId: number; unit: string; qtyMicro: number }>();
  for (const m of movements) {
    const key = `${m.materialId}:${m.unit}`;
    const cur = map.get(key) ?? { materialId: m.materialId, unit: m.unit, qtyMicro: 0 };
    cur.qtyMicro += m.qtyMicro;
    map.set(key, cur);
  }
  return [...map.values()];
}

export const MICRO_UNIT = MICRO;
