import { prisma } from "@/lib/db";

/** One read-only P&L projection shared by the report and dashboard. */
export async function profitAndLoss(from: Date, to: Date) {
  const [sales, saleItems, returns, returnItems, grns, cashflow, categories, waives, reconciliations, driverRents, driverWaives] = await Promise.all([
    prisma.directSale.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.directSaleItem.findMany({ where: { sale: { isVoid: false, date: { gte: from, lte: to } } } }),
    prisma.materialReturn.findMany({ where: { isVoid: false, date: { gte: from, lte: to } }, include: { items: true } }),
    prisma.materialReturnItem.findMany({ where: { ret: { isVoid: false, date: { gte: from, lte: to } } } }),
    prisma.grn.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.cashFlowEntry.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.cashFlowCategory.findMany(),
    prisma.waiveOff.aggregate({ where: { date: { gte: from, lte: to } }, _sum: { amountPaisa: true } }),
    prisma.accountReconciliation.findMany({ where: { date: { gte: from, lte: to }, differencePaisa: { not: 0 } } }),
    prisma.deliveryRent.aggregate({ where: { isVoid: false, date: { gte: from, lte: to } }, _sum: { rentPaisa: true } }),
    prisma.driverWaiveOff.aggregate({ where: { isVoid: false, date: { gte: from, lte: to } }, _sum: { amountPaisa: true } }),
  ]);

  const grossSales = sales.reduce((sum, sale) => sum + sale.subtotalPaisa, 0);
  const discounts = sales.reduce((sum, sale) => sum + sale.discountPaisa, 0);
  const freightBilled = sales.reduce((sum, sale) => sum + sale.freightPaisa, 0);
  const billedNet = sales.reduce((sum, sale) => sum + sale.totalPaisa, 0);
  const returnCredits = returns.reduce((sum, row) => sum + row.totalPaisa, 0);
  const cogs = sales.reduce((sum, sale) => sum + sale.costPaisa, 0);
  const returnCost = returns.reduce((sum, row) => sum + row.costPaisa, 0);
  const netRevenue = billedNet - returnCredits;
  const netCogs = cogs - returnCost;
  const reportedGrossProfit = netRevenue - netCogs;

  const unresolvedSaleRevenue = saleItems
    .filter((item) => !item.costKnown)
    .reduce((sum, item) => sum + Math.max(0, item.amountPaisa - item.discountPaisa), 0);
  const unresolvedReturnCredits = returnItems
    .filter((item) => !item.costKnown)
    .reduce((sum, item) => sum + Math.max(0, item.amountPaisa), 0);
  const recordedRevenue = netRevenue - unresolvedSaleRevenue - unresolvedReturnCredits;
  const grossProfit = recordedRevenue - netCogs;
  const unresolvedCount = saleItems.filter((item) => !item.costKnown).length + returnItems.filter((item) => !item.costKnown).length;

  const grnExpense = grns.reduce((sum, grn) => sum + grn.expensePaisa, 0);
  const catName = new Map(categories.map((category) => [category.id, category.name]));
  const catDir = new Map(categories.map((category) => [category.id, category.direction]));
  const opex = new Map<string, number>();
  let otherIncome = 0;
  for (const entry of cashflow) {
    const direction = entry.categoryId ? catDir.get(entry.categoryId) : "OUT";
    if (direction === "IN") otherIncome += entry.amountPaisa;
    else {
      const key = entry.categoryId ? catName.get(entry.categoryId) ?? "Other" : "Uncategorised";
      opex.set(key, (opex.get(key) ?? 0) + entry.amountPaisa);
    }
  }
  const totalOpex = [...opex.values()].reduce((sum, value) => sum + value, 0);
  const waiveLoss = waives._sum.amountPaisa ?? 0;
  const driverRentExpense = driverRents._sum.rentPaisa ?? 0;
  const driverWaiveGain = driverWaives._sum.amountPaisa ?? 0;
  const reconciliationLoss = reconciliations.reduce((sum, row) => sum + Math.max(0, -row.differencePaisa), 0);
  const reconciliationGain = reconciliations.reduce((sum, row) => sum + Math.max(0, row.differencePaisa), 0);
  const netProfit = grossProfit - grnExpense - driverRentExpense - totalOpex + otherIncome - waiveLoss + driverWaiveGain - reconciliationLoss + reconciliationGain;

  const materialIds = [...new Set(saleItems.map((item) => item.materialId))].filter((id) => id > 0);
  const materials = materialIds.length ? await prisma.material.findMany({ where: { id: { in: materialIds } }, select: { id: true, name: true } }) : [];
  const materialName = new Map(materials.map((material) => [material.id, material.name]));
  const byMaterial = new Map<number, { revenue: number; cost: number }>();
  for (const item of saleItems) {
    if (!item.materialId) continue;
    const current = byMaterial.get(item.materialId) ?? { revenue: 0, cost: 0 };
    current.revenue += item.amountPaisa - item.discountPaisa;
    current.cost += item.costPaisa;
    byMaterial.set(item.materialId, current);
  }
  for (const item of returnItems) {
    if (!item.materialId) continue;
    const current = byMaterial.get(item.materialId) ?? { revenue: 0, cost: 0 };
    current.revenue -= item.amountPaisa;
    current.cost -= item.costPaisa;
    byMaterial.set(item.materialId, current);
  }

  return {
    grossSales, discounts, freightBilled, billedNet, returnCredits, cogs, returnCost,
    netRevenue, netCogs, reportedGrossProfit, unresolvedSaleRevenue, unresolvedReturnCredits,
    recordedRevenue, grossProfit, unresolvedCount, grnExpense, opex, totalOpex, otherIncome,
    waiveLoss, driverRentExpense, driverWaiveGain, reconciliationLoss, reconciliationGain, netProfit,
    goodsReceived: grns.reduce((sum, grn) => sum + grn.subtotalPaisa, 0),
    landedCharges: grns.reduce((sum, grn) => sum + grn.landedPaisa, 0),
    byMaterial: [...byMaterial.entries()].map(([id, value]) => ({ id, name: materialName.get(id) ?? "Service / other", ...value })),
    formulaCheck: netRevenue - (grossSales - discounts + freightBilled - returnCredits),
  };
}
