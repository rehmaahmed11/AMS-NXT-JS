import { Prisma } from "@prisma/client";
import { MICRO, allocateMicro } from "./units";
import { mulPaisa, proratePaisa, rateFromAmount } from "./money";

/**
 * FIFO layered costing.
 *
 * Issues are dated: a layer is eligible on its receipt day and every earlier
 * day, never before it. Every issue records immutable lot evidence so returns
 * and voids can restore the original lots instead of inventing a fresh layer.
 */

export function convertQty(qty: number, from: string, to: string, kgPerBag: number): number {
  if (from === to) return qty;
  if (!kgPerBag) return 0;
  if (from === "BAGS" && to === "KG") return Math.round((qty * kgPerBag * MICRO) / MICRO);
  if (from === "KG" && to === "BAGS") return Math.round((qty / kgPerBag) * MICRO);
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

function scaleMicro(value: number, part: number, whole: number): number {
  if (!whole || !part) return 0;
  const n = BigInt(Math.trunc(value)) * BigInt(Math.trunc(part));
  const d = BigInt(Math.trunc(whole));
  const neg = n < 0n;
  const a = neg ? -n : n;
  let q = a / d;
  if ((a % d) * 2n >= d) q += 1n;
  return Number(neg ? -q : q);
}

function issueDayEnd(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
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
    sourceItemId?: number | null;
    notes?: string;
    grnId?: number | null;
    grnItemId?: number | null;
    costKnown?: boolean;
    costAdjustmentPaisa?: number;
  }
) {
  const qty = Math.abs(Math.trunc(args.qtyMicro));
  if (!qty) throw new Error("A stock receipt needs a non-zero quantity.");
  const adjustment = Math.trunc(args.costAdjustmentPaisa ?? 0);
  const amountPaisa = mulPaisa(args.unitCostPaisa, qty) + adjustment;
  const costKnown = args.costKnown ?? true;

  await tx.stockMovement.create({
    data: {
      date: args.date,
      materialId: args.materialId,
      qtyMicro: qty,
      unit: args.unit,
      kind: args.kind,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      sourceItemId: args.sourceItemId ?? null,
      ratePaisa: args.unitCostPaisa,
      costPaisa: amountPaisa,
      costKnown,
      notes: args.notes ?? "",
    },
  });

  await tx.grnAllocation.create({
    data: {
      grnId: args.grnId ?? 0,
      grnItemId: args.grnItemId ?? 0,
      materialId: args.materialId,
      unit: args.unit,
      qtyInMicro: qty,
      qtyRemainingMicro: qty,
      unitCostPaisa: args.unitCostPaisa,
      costAdjustmentPaisa: adjustment,
      costKnown,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      createdAt: args.date,
    },
  });

  return amountPaisa;
}

export type ConsumeResult = {
  costPaisa: number;
  consumed: { layerId: number; qtyMicro: number; costPaisa: number }[];
  shortfallMicro: number;
  costKnown: boolean;
};

/** Consume eligible layers oldest-first. A disallowed shortfall aborts before writing. */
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
    sourceItemId?: number | null;
    allowShortfall?: boolean;
    materialName?: string;
  }
): Promise<ConsumeResult> {
  const requested = Math.abs(Math.trunc(args.qtyMicro));
  if (!requested) throw new Error("A stock issue needs a non-zero quantity.");

  const layers = await tx.grnAllocation.findMany({
    where: {
      materialId: args.materialId,
      qtyRemainingMicro: { gt: 0 },
      createdAt: { lt: issueDayEnd(args.date) },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  let need = requested;
  const plan: { layer: (typeof layers)[number]; takeLayer: number; takeIssue: number; costPaisa: number }[] = [];
  let cost = 0;

  for (const layer of layers) {
    if (need <= 0) break;
    const availableInIssueUnit = layerQtyIn(
      { qtyRemainingMicro: layer.qtyRemainingMicro, unit: layer.unit },
      args.unit,
      args.kgPerBag
    );
    if (availableInIssueUnit <= 0) continue;

    const takeIssue = Math.min(need, availableInIssueUnit);
    const takeLayer = scaleMicro(layer.qtyRemainingMicro, takeIssue, availableInIssueUnit);
    if (takeLayer <= 0) continue;
    const partCost = mulPaisa(layer.unitCostPaisa, takeLayer)
      + proratePaisa(layer.costAdjustmentPaisa, takeLayer, layer.qtyInMicro);
    plan.push({ layer, takeLayer, takeIssue, costPaisa: partCost });
    cost += partCost;
    need -= takeIssue;
  }

  if (need > 0 && !args.allowShortfall) {
    const name = args.materialName ? ` for ${args.materialName}` : "";
    throw new Error(
      `Not enough stock${name}: short by ${(need / MICRO).toFixed(6)} ${args.unit}. Receive goods or enable negative stock.`
    );
  }

  for (const part of plan) {
    await tx.grnAllocation.update({
      where: { id: part.layer.id },
      data: { qtyRemainingMicro: { decrement: part.takeLayer } },
    });
    await tx.stockIssueAllocation.create({
      data: {
        layerId: part.layer.id,
        materialId: args.materialId,
        sourceType: args.sourceType,
        sourceId: args.sourceId ?? 0,
        sourceItemId: args.sourceItemId ?? null,
        qtyMicro: part.takeLayer,
        issueQtyMicro: part.takeIssue,
        issueUnit: args.unit,
        costPaisa: part.costPaisa,
        date: args.date,
      },
    });
  }

  const costKnown = need === 0 && plan.every((part) => part.layer.costKnown);
  await tx.stockMovement.create({
    data: {
      date: args.date,
      materialId: args.materialId,
      qtyMicro: -requested,
      unit: args.unit,
      kind: args.kind,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      sourceItemId: args.sourceItemId ?? null,
      ratePaisa: rateFromAmount(cost, requested),
      costPaisa: cost,
      costKnown,
      notes: need > 0 ? `short by ${(need / MICRO).toFixed(6)} ${args.unit}` : "",
    },
  });

  return {
    costPaisa: cost,
    consumed: plan.map((part) => ({ layerId: part.layer.id, qtyMicro: part.takeLayer, costPaisa: part.costPaisa })),
    shortfallMicro: need,
    costKnown,
  };
}

/** Fallback restoration for legacy issues that predate immutable lot evidence. */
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
    sourceItemId?: number | null;
    notes?: string;
    costKnown?: boolean;
  }
) {
  const qty = Math.abs(Math.trunc(args.qtyMicro));
  if (!qty) throw new Error("A stock restoration needs a non-zero quantity.");
  const safeCost = Math.max(0, Math.trunc(args.costPaisa));
  const unitCost = rateFromAmount(safeCost, qty);
  const costAdjustment = safeCost - mulPaisa(unitCost, qty);
  const costKnown = args.costKnown ?? true;

  await tx.stockMovement.create({
    data: {
      date: args.date,
      materialId: args.materialId,
      qtyMicro: qty,
      unit: args.unit,
      kind: args.kind,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      sourceItemId: args.sourceItemId ?? null,
      ratePaisa: unitCost,
      costPaisa: safeCost,
      costKnown,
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
      unitCostPaisa: unitCost,
      costAdjustmentPaisa: costAdjustment,
      costKnown,
      sourceType: args.sourceType,
      sourceId: args.sourceId ?? null,
      createdAt: args.date,
    },
  });

  return { costPaisa: safeCost, qtyMicro: qty, unit: args.unit, costKnown };
}

/**
 * Restore a proportional slice of the exact lots consumed by a source item.
 * Returns null when no immutable evidence exists so callers can use the
 * explicitly-labelled legacy fallback instead.
 */
export async function restoreIssuedStock(
  tx: Prisma.TransactionClient,
  args: {
    materialId: number;
    qtyMicro: number;
    unit: string;
    kgPerBag: number;
    date: Date;
    kind: string;
    sourceType: string;
    lookupSourceType?: string;
    sourceId: number;
    sourceItemId: number;
    movementSourceItemId?: number | null;
    notes?: string;
  }
): Promise<{ costPaisa: number; qtyMicro: number; unit: string; costKnown: boolean } | null> {
  const lookupSourceType = args.lookupSourceType ?? args.sourceType;
  const issues = await tx.stockIssueAllocation.findMany({
    where: { sourceType: lookupSourceType, sourceId: args.sourceId, sourceItemId: args.sourceItemId },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  if (!issues.length) return null;

  const issueUnit = issues[0].issueUnit;
  const requestedInIssueUnit = convertQty(Math.abs(args.qtyMicro), args.unit, issueUnit, args.kgPerBag);
  if (requestedInIssueUnit <= 0) throw new Error("The return unit cannot be converted to the original issue unit.");

  const restored = await tx.stockRestoreAllocation.findMany({
    where: { issueAllocationId: { in: issues.map((issue) => issue.id) } },
  });
  const restoredByIssue = new Map<number, number>();
  for (const row of restored) {
    restoredByIssue.set(row.issueAllocationId, (restoredByIssue.get(row.issueAllocationId) ?? 0) + row.issueQtyMicro);
  }

  const remaining = issues.map((issue) => Math.max(0, issue.issueQtyMicro - (restoredByIssue.get(issue.id) ?? 0)));
  const totalRestorable = remaining.reduce((a, b) => a + b, 0);
  if (requestedInIssueUnit > totalRestorable) {
    throw new Error(`Only ${(totalRestorable / MICRO).toFixed(6)} ${issueUnit} of this supplied line remains returnable.`);
  }

  const takes = allocateMicro(requestedInIssueUnit, remaining);
  const layers = await tx.grnAllocation.findMany({ where: { id: { in: issues.map((issue) => issue.layerId) } } });
  const layerById = new Map(layers.map((layer) => [layer.id, layer]));
  let cost = 0;

  for (let i = 0; i < issues.length; i += 1) {
    const issue = issues[i];
    const takeIssue = takes[i];
    if (!takeIssue) continue;
    const layer = layerById.get(issue.layerId);
    if (!layer) throw new Error("An original FIFO lot is missing; restoration was blocked.");
    const takeLayer = scaleMicro(issue.qtyMicro, takeIssue, issue.issueQtyMicro);
    const partCost = proratePaisa(issue.costPaisa, takeLayer, issue.qtyMicro);
    await tx.grnAllocation.update({
      where: { id: layer.id },
      data: { qtyRemainingMicro: { increment: takeLayer } },
    });
    await tx.stockRestoreAllocation.create({
      data: {
        issueAllocationId: issue.id,
        layerId: layer.id,
        materialId: args.materialId,
        sourceType: args.sourceType,
        sourceId: args.sourceId,
        sourceItemId: args.sourceItemId,
        qtyMicro: takeLayer,
        issueQtyMicro: takeIssue,
        issueUnit,
        costPaisa: partCost,
        date: args.date,
      },
    });
    cost += partCost;
  }

  await tx.stockMovement.create({
    data: {
      date: args.date,
      materialId: args.materialId,
      qtyMicro: requestedInIssueUnit,
      unit: issueUnit,
      kind: args.kind,
      sourceType: args.sourceType,
      sourceId: args.sourceId,
      sourceItemId: args.movementSourceItemId ?? args.sourceItemId,
      ratePaisa: rateFromAmount(cost, requestedInIssueUnit),
      costPaisa: cost,
      costKnown: layers.every((layer) => layer.costKnown),
      notes: args.notes ?? "",
    },
  });

  return { costPaisa: cost, qtyMicro: requestedInIssueUnit, unit: issueUnit, costKnown: layers.every((layer) => layer.costKnown) };
}

/** Stock on hand per material, expressed separately per unit. */
export async function stockOnHand(materialId?: number) {
  const { prisma } = await import("./db");
  const movements = await prisma.stockMovement.findMany({
    where: materialId ? { materialId } : undefined,
    select: { materialId: true, unit: true, qtyMicro: true },
  });
  const map = new Map<string, { materialId: number; unit: string; qtyMicro: number }>();
  for (const movement of movements) {
    const key = `${movement.materialId}:${movement.unit}`;
    const current = map.get(key) ?? { materialId: movement.materialId, unit: movement.unit, qtyMicro: 0 };
    current.qtyMicro += movement.qtyMicro;
    map.set(key, current);
  }
  return [...map.values()];
}

export const MICRO_UNIT = MICRO;
