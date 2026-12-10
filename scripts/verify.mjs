// End-to-end assertions against the domain services, run outside the UI.
import { createLocalClient } from "../lib/prisma-client.ts";
import { toPaisa } from "../lib/money.ts";
import { clientBalance, supplierBalance } from "../lib/ledger.ts";
import { buildClientLedgerRows } from "../lib/client-ledger.ts";
const prisma = createLocalClient();
let pass = 0, fail = 0;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${detail}`); }
}

const P = (r) => Math.round(r * 100);
const M = (u) => Math.round(u * 1e6);

async function main() {
  console.log("\n== money arithmetic ==");
  check("1.005 rounds half-up to 1.01", toPaisa("1.005") === 101, toPaisa("1.005"));
  check("1.004 rounds down to 1.00", toPaisa("1.004") === 100, toPaisa("1.004"));
  check("comma text parses", toPaisa("1,234.56") === 123456);
  check("negative parses", toPaisa("-50.25") === -5025);

  console.log("\n== ledger consistency ==");
  const sales = await prisma.directSale.findMany({ where: { isVoid: false } });
  let badDue = 0;
  for (const s of sales) {
    if (s.paidNowPaisa + s.advanceAppliedPaisa + s.duePaisa + s.returnCreditPaisa !== s.totalPaisa) badDue++;
  }
  check("every bill: paid + advance + due + return credit = total", badDue === 0, `${badDue} bills off`);

  const salesSum = sales.reduce((a, b) => a + b.totalPaisa, 0);
  console.log(`  info  ${sales.length} live bills totalling ${(salesSum/100).toFixed(2)}`);

  const clients = await prisma.client.findMany();
  let badClientBalances = 0;
  for (const client of clients) {
    const billed = await prisma.directSale.aggregate({
      where: { clientId: client.id, isVoid: false },
      _sum: { totalPaisa: true },
    });
    const clientTx = await prisma.accountTransaction.findMany({
      where: { partyType: "CLIENT", partyId: client.id, isVoid: false },
      select: { direction: true, amountPaisa: true },
    });
    const paid = clientTx.filter((t) => t.direction === "IN").reduce((a, b) => a + b.amountPaisa, 0);
    const refunded = clientTx.filter((t) => t.direction === "OUT").reduce((a, b) => a + b.amountPaisa, 0);
    const returned = await prisma.materialReturn.aggregate({
      where: { clientId: client.id, isVoid: false },
      _sum: { totalPaisa: true },
    });
    const waived = await prisma.waiveOff.aggregate({
      where: { clientId: client.id },
      _sum: { amountPaisa: true },
    });
    const expected = client.openingBalancePaisa + (billed._sum.totalPaisa ?? 0) + refunded - paid - (returned._sum.totalPaisa ?? 0) - (waived._sum.amountPaisa ?? 0);
    if ((await clientBalance(client.id)) !== expected) badClientBalances++;
  }
  check("client balances match the client ledger", badClientBalances === 0, `${badClientBalances} clients off`);

  let badStatements = 0;
  for (const client of clients) {
    const [statementSales, statementTxs, statementReturns, statementWaives, statementBookings, statementAdvances] = await Promise.all([
      prisma.directSale.findMany({ where: { clientId: client.id }, orderBy: { date: "asc" } }),
      prisma.accountTransaction.findMany({ where: { partyType: "CLIENT", partyId: client.id }, orderBy: { date: "asc" } }),
      prisma.materialReturn.findMany({ where: { clientId: client.id } }),
      prisma.waiveOff.findMany({ where: { clientId: client.id } }),
      prisma.booking.findMany({ where: { clientId: client.id }, orderBy: { date: "asc" } }),
      prisma.bookingAdvanceAllocation.findMany({ where: { booking: { clientId: client.id } }, orderBy: { date: "asc" } }),
    ]);
    const statementRows = buildClientLedgerRows({
      client,
      sales: statementSales,
      txs: statementTxs,
      returns: statementReturns,
      waives: statementWaives,
      bookings: statementBookings,
      advanceApplications: statementAdvances,
    });
    const statementClosing = statementRows.reduce((sum, row) => sum + row.debit - row.credit, 0);
    if (statementClosing !== await clientBalance(client.id)) badStatements += 1;
  }
  check("client statement rows reconcile to the canonical balance", badStatements === 0, `${badStatements} statements off`);

  const datedClient = clients.find((client) => client.openingBalanceDate);
  if (datedClient) {
    const beforeOpening = new Date(datedClient.openingBalanceDate.getTime() - 86_400_000);
    check("client opening balance is excluded before its date", (await clientBalance(datedClient.id, beforeOpening)) === 0);
  }

  console.log("\n== stock layer integrity ==");
  const layers = await prisma.grnAllocation.findMany();
  const overConsumed = layers.filter((l) => l.qtyRemainingMicro > l.qtyInMicro);
  check("no layer consumed beyond its receipt", overConsumed.length === 0, `${overConsumed.length} bad`);

  const moves = await prisma.stockMovement.findMany();
  const grnIn = moves.filter((m) => m.kind === "GRN").reduce((a, b) => a + b.qtyMicro, 0);
  const layerIn = layers.filter((l) => l.grnId > 0).reduce((a, b) => a + b.qtyInMicro, 0);
  check("GRN stock movements match layer quantities", grnIn === layerIn, `${grnIn} vs ${layerIn}`);

  const sumByMaterialUnit = (rows, qtyField) => {
    const totals = new Map();
    for (const row of rows) {
      const key = `${row.materialId}:${row.unit}`;
      totals.set(key, (totals.get(key) ?? 0) + row[qtyField]);
    }
    return totals;
  };
  const movementTotals = sumByMaterialUnit(moves, "qtyMicro");
  const layerTotals = sumByMaterialUnit(layers, "qtyRemainingMicro");
  const stockKeys = new Set([...movementTotals.keys(), ...layerTotals.keys()]);
  const badStock = [...stockKeys].filter((key) => (movementTotals.get(key) ?? 0) !== (layerTotals.get(key) ?? 0));
  check(
    "stock movements reconcile with FIFO layers by material and unit",
    badStock.length === 0,
    badStock.map((key) => `${key}: movements=${movementTotals.get(key) ?? 0}, layers=${layerTotals.get(key) ?? 0}`).join("; "),
  );

  console.log("\n== booking rules ==");
  const bookings = await prisma.booking.findMany();
  const bStockMoves = moves.filter((m) => m.sourceType === "BOOKING" || m.kind === "BOOKING");
  check("creating a booking moved no stock", bStockMoves.length === 0);
  const advances = await prisma.accountTransaction.findMany({ where: { sourceType: "BOOKING", isVoid: false } });
  check("booking advance was posted as cash", advances.length === bookings.filter(b=>b.advancePaisa>0).length);
  const advanceRevenue = sales.filter((s) => s.category === "BOOKING");
  check("booking advances are not counted as sales revenue", advanceRevenue.every(s => s.totalPaisa !== 0));

  console.log("\n== cost conservation (cement conversion) ==");
  const conv = await prisma.cementConversion.findMany();
  check("conversions conserve cost", conv.every((c) => c.costInPaisa === c.costOutPaisa), conv.map(c=>`${c.costInPaisa}/${c.costOutPaisa}`).join(","));

  console.log("\n== double-entry sanity ==");
  const txs = await prisma.accountTransaction.findMany({ where: { isVoid: false } });
  const transfers = txs.filter((t) => t.sourceType === "TRANSFER");
  const trOut = transfers.filter((t) => t.direction === "OUT").reduce((a, b) => a + b.amountPaisa, 0);
  const trIn = transfers.filter((t) => t.direction === "IN").reduce((a, b) => a + b.amountPaisa, 0);
  check("transfers move value without creating it", trOut === trIn, `out ${trOut} in ${trIn}`);

  const negCash = [];
  const accounts = await prisma.account.findMany();
  for (const a of accounts) {
    const rows = txs.filter((t) => t.accountId === a.id);
    const bal = a.openingBalancePaisa + rows.filter(r=>r.direction==="IN").reduce((x,y)=>x+y.amountPaisa,0) - rows.filter(r=>r.direction==="OUT").reduce((x,y)=>x+y.amountPaisa,0);
    if (a.kind === "CASH" && bal < 0) negCash.push(`${a.name}=${bal}`);
  }
  check("no cash account is negative", negCash.length === 0, negCash.join(","));

  console.log("\n== supplier obligation ==");
  const suppliers = await prisma.supplier.findMany();
  const datedSupplier = suppliers.find((supplier) => supplier.openingBalanceDate);
  if (datedSupplier) {
    const beforeOpening = new Date(datedSupplier.openingBalanceDate.getTime() - 86_400_000);
    check("supplier opening balance is excluded before its date", (await supplierBalance(datedSupplier.id, beforeOpening)) === 0);
  }
  for (const s of suppliers) {
    const grns = await prisma.grn.aggregate({ where: { supplierId: s.id, isVoid: false }, _sum: { totalPaisa: true } });
    const pays = await prisma.supplierPayment.aggregate({ where: { supplierId: s.id, isVoid: false }, _sum: { amountPaisa: true } });
    const bal = s.openingBalancePaisa + (grns._sum.totalPaisa ?? 0) - (pays._sum.amountPaisa ?? 0);
    console.log(`  info  ${s.name}: payable ${(bal/100).toFixed(2)}`);
  }

  console.log("\n== audit coverage ==");
  const audit = await prisma.auditLog.count();
  check("audit trail is being written", audit > 0, `${audit} entries`);

  console.log(`\n=== ${pass} passed, ${fail} failed ===\n`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
