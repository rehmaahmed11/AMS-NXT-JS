// Exercises the real FIFO engine against a scratch material.
import { createLocalClient } from "../lib/prisma-client.ts";
import { consumeFifo, receiveStock, restoreStock } from "../lib/stock.ts";
import { postMoney, accountBalance } from "../lib/ledger.ts";

const prisma = createLocalClient();
const M = (u) => Math.round(u * 1e6);
const P = (r) => Math.round(r * 100);
let pass = 0, fail = 0;
const check = (n, c, d = "") => { c ? (pass++, console.log(`  PASS  ${n}`)) : (fail++, console.log(`  FAIL  ${n} ${d}`)); };

async function main() {
  // scratch material so seeded data is untouched
  const mat = await prisma.material.create({
    data: { name: "ZZ Test Cement", unit: "BAGS", isBagConvertible: true, kgPerBag: 50 },
  });

  console.log("\n== FIFO across two receipts ==");
  await prisma.$transaction(async (tx) => {
    await receiveStock(tx, { materialId: mat.id, qtyMicro: M(100), unit: "BAGS", unitCostPaisa: P(1000), date: new Date("2026-01-01"), kind: "GRN", sourceType: "GRN", sourceId: 9001, grnId: 9001, grnItemId: 9001 });
    await receiveStock(tx, { materialId: mat.id, qtyMicro: M(100), unit: "BAGS", unitCostPaisa: P(1200), date: new Date("2026-02-01"), kind: "GRN", sourceType: "GRN", sourceId: 9002, grnId: 9002, grnItemId: 9002 });
  });
  check("two layers created", (await prisma.grnAllocation.count({ where: { materialId: mat.id } })) === 2);

  let cost1 = 0;
  await prisma.$transaction(async (tx) => {
    const r = await consumeFifo(tx, { materialId: mat.id, qtyMicro: M(60), unit: "BAGS", kgPerBag: 50, date: new Date("2026-03-01"), kind: "SALE", sourceType: "TEST" });
    cost1 = r.costPaisa;
  });
  // 60 bags should come entirely from the cheap first layer: 60 * 1000 = 60,000
  check("first issue took the oldest (cheapest) layer", cost1 === P(60000), `got ${cost1/100}`);

  let cost2 = 0;
  await prisma.$transaction(async (tx) => {
    const r = await consumeFifo(tx, { materialId: mat.id, qtyMicro: M(60), unit: "BAGS", kgPerBag: 50, date: new Date("2026-03-02"), kind: "SALE", sourceType: "TEST" });
    cost2 = r.costPaisa;
  });
  // 40 remaining @1000 + 20 @1200 = 40,000 + 24,000 = 64,000
  check("second issue spans both layers at their own cost", cost2 === P(64000), `got ${cost2/100}`);

  const layers = await prisma.grnAllocation.findMany({ where: { materialId: mat.id }, orderBy: { id: "asc" } });
  check("first layer fully consumed", layers[0].qtyRemainingMicro === 0, String(layers[0].qtyRemainingMicro));
  check("second layer partly consumed", layers[1].qtyRemainingMicro === M(80), String(layers[1].qtyRemainingMicro));

  console.log("\n== shortfall is reported, never invented ==");
  let short = 0;
  await prisma.$transaction(async (tx) => {
    const r = await consumeFifo(tx, { materialId: mat.id, qtyMicro: M(100), unit: "BAGS", kgPerBag: 50, date: new Date("2026-03-03"), kind: "SALE", sourceType: "TEST", allowShortfall: true });
    short = r.shortfallMicro;
  });
  check("shortfall of 20 bags reported", short === M(20), String(short));

  console.log("\n== bag to KG conversion keeps value ==");
  const mat2 = await prisma.material.create({ data: { name: "ZZ Conv Cement", unit: "BAGS", isBagConvertible: true, kgPerBag: 50 } });
  await prisma.$transaction(async (tx) => {
    await receiveStock(tx, { materialId: mat2.id, qtyMicro: M(10), unit: "BAGS", unitCostPaisa: P(1250), date: new Date("2026-04-01"), kind: "GRN", sourceType: "GRN", sourceId: 9101, grnId: 9101, grnItemId: 9101 });
  });
  let outCost = 0;
  await prisma.$transaction(async (tx) => {
    const out = await consumeFifo(tx, { materialId: mat2.id, qtyMicro: M(4), unit: "BAGS", kgPerBag: 50, date: new Date("2026-04-02"), kind: "CONVERT_OUT", sourceType: "CONVERSION" });
    outCost = out.costPaisa;
    const kg = M(200); // 4 bags * 50kg
    const unitCostKg = Math.round((outCost * 1e6) / kg);
    await receiveStock(tx, { materialId: mat2.id, qtyMicro: kg, unit: "KG", unitCostPaisa: unitCostKg, date: new Date("2026-04-02"), kind: "CONVERT_IN", sourceType: "CONVERSION" });
  });
  const inCost = await prisma.stockMovement.aggregate({ where: { materialId: mat2.id, kind: "CONVERT_IN" }, _sum: { costPaisa: true } });
  check("4 bags cost 5,000", outCost === P(5000), `${outCost/100}`);
  check("conversion produced equal value as KG", (inCost._sum.costPaisa ?? 0) === outCost, `${(inCost._sum.costPaisa??0)/100} vs ${outCost/100}`);

  console.log("\n== cross-unit sale draws the same stock ==");
  // sell 100kg: should be satisfied from the KG layer just created
  let kgCost = 0;
  await prisma.$transaction(async (tx) => {
    const r = await consumeFifo(tx, { materialId: mat2.id, qtyMicro: M(100), unit: "KG", kgPerBag: 50, date: new Date("2026-04-03"), kind: "SALE", sourceType: "TEST" });
    kgCost = r.costPaisa;
  });
  check("100kg sold at the converted cost rate", kgCost === P(2500), `${kgCost/100}`);

  console.log("\n== money guardrails ==");
  const acc = await prisma.account.create({ data: { name: "ZZ Test Cash", kind: "CASH", openingBalancePaisa: P(1000) } });
  let blocked = false;
  try {
    await prisma.$transaction(async (tx) => {
      await postMoney(tx, { accountId: acc.id, date: new Date(), amountPaisa: P(5000), direction: "OUT", sourceType: "TEST" });
    });
  } catch { blocked = true; }
  check("cash account refuses to go negative", blocked);

  await prisma.$transaction(async (tx) => {
    await postMoney(tx, { accountId: acc.id, date: new Date(), amountPaisa: P(400), direction: "IN", sourceType: "TEST" });
  });
  const bal = await accountBalance(prisma, acc.id);
  check("balance arithmetic is exact", bal === P(1400), `${bal/100}`);

  console.log("\n== restore puts stock back at its own cost ==");
  await prisma.$transaction(async (tx) => {
    await restoreStock(tx, { materialId: mat.id, qtyMicro: M(10), unit: "BAGS", costPaisa: P(12000), date: new Date(), kind: "RETURN", sourceType: "TEST" });
  });
  const back = await prisma.grnAllocation.findFirst({ where: { materialId: mat.id }, orderBy: { id: "desc" } });
  check("restored layer carries the returned cost", back.unitCostPaisa === P(1200), `${back.unitCostPaisa/100}`);

  // ── cleanup ──
  await prisma.stockMovement.deleteMany({ where: { materialId: { in: [mat.id, mat2.id] } } });
  await prisma.grnAllocation.deleteMany({ where: { materialId: { in: [mat.id, mat2.id] } } });
  await prisma.accountTransaction.deleteMany({ where: { accountId: acc.id } });
  await prisma.account.delete({ where: { id: acc.id } });
  await prisma.material.deleteMany({ where: { id: { in: [mat.id, mat2.id] } } });
  console.log("  info  scratch data cleaned up");

  console.log(`\n=== ${pass} passed, ${fail} failed ===\n`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
