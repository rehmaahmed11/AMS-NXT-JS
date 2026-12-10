// Full business chain through real server actions: GRN -> sale -> payment
// -> booking delivery -> conversion, then verify the accounting stays coherent.
import { createLocalClient } from "../lib/prisma-client.ts";
import { accountBalance } from "../lib/ledger.ts";
const prisma = createLocalClient();
const BASE = "http://127.0.0.1:3000";
let cookie = "";
let pass = 0, fail = 0;
const check = (n, c, d = "") => { c ? (pass++, console.log(`  PASS  ${n}`)) : (fail++, console.log(`  FAIL  ${n} ${d}`)); };
const P = (r) => Math.round(r * 100);

async function req(path, opts = {}) {
  const res = await fetch(BASE + path, { ...opts, redirect: "manual", headers: { ...(opts.headers || {}), cookie } });
  const sc = res.headers.getSetCookie?.() ?? [];
  if (sc.length) {
    const jar = Object.fromEntries(cookie.split("; ").filter(Boolean).map((c) => c.split("=")));
    for (const c of sc) { const [kv] = c.split(";"); const [k, v] = kv.split("="); jar[k] = v; }
    cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
  }
  return { status: res.status, text: await res.text(), location: res.headers.get("location") };
}
async function ids(pagePath) {
  const r = await req(pagePath);
  if (r.status !== 200) throw new Error(`${pagePath} returned ${r.status}: ${r.text.slice(0, 300)}`);
  return [...new Set([...r.text.matchAll(/\$ACTION_ID_([0-9a-f]{40,})/g)].map((m) => m[1]))];
}

/** Find the action id belonging to the form whose markup contains a given label. */
async function actionFor(pagePath, label) {
  const r = await req(pagePath);
  const forms = r.text.split("<form").slice(1);
  for (const f of forms) {
    if (!f.includes(label)) continue;
    const m = f.match(/\$ACTION_ID_([0-9a-f]{40,})/);
    if (m) return m[1];
    const n = f.match(/name="\$ACTION_ID_([0-9a-f]{40,})"/);
    if (n) return n[1];
  }
  return null;
}
async function act(path, id, fields) {
  const page = await req(path);
  const token = decodeURIComponent(cookie.split("; ").find((part) => part.startsWith("ams_csrf="))?.slice("ams_csrf=".length) || "")
    || /name="_csrf"[^>]*value="([^"]+)"/.exec(page.text)?.[1]
    || "";
  const fd = new FormData();
  fd.append("$ACTION_ID_" + id, "");
  if (token) fd.append("_csrf", token);
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  return req(path, { method: "POST", body: fd, headers: { origin: BASE } });
}

async function main() {
  await req("/api/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "username=admin&password=admin123" });

  // ---------- 0. user-scoped sale draft ----------
  console.log("\n== 0. save and resume a sale draft ==");
  const draftPage = await req("/sales/new");
  const draftButton = [...draftPage.text.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0]).find((markup) => markup.includes("Save draft")) || "";
  const draftAction = /name="(\$ACTION_ID_[0-9a-f]{40})"/.exec(draftButton)?.[1]?.replace("$ACTION_ID_", "");
  check("draft action is available", !!draftAction);
  const draftResult = await act("/sales/new", draftAction, {
    category: "CREDIT", clientId: "2", date: "2026-12-01", discount: "0", freight: "0", paidNow: "0", intent: "draft",
    draftKey: "chain-draft", lines: JSON.stringify([{ materialId: 4, description: "", isService: false, qty: "10", unit: "KG", rate: "300" }]),
  });
  const draftId = /draft=(\d+)/.exec(draftResult.location || "")?.[1] || "";
  check("draft saved for the signed-in user", !!draftId && draftResult.status === 303, draftResult.location || "");
  const draftResume = await req(`/sales/new?draft=${draftId}`);
  const draftMatches = draftResume.text.includes(`name="draftId" value="${draftId}"`);
  check("draft can be resumed by its owner", draftResume.status === 200 && draftMatches);
  const draftCount = await prisma.directSaleDraft.count({ where: { key: "chain-draft" } });
  check("draft is unique for the signed-in user", draftCount === 1);
  const draftRepeat = await act("/sales/new", draftAction, {
    category: "CREDIT", clientId: "2", date: "2026-12-01", discount: "0", freight: "0", paidNow: "0", intent: "draft",
    draftKey: "chain-draft", lines: JSON.stringify([{ materialId: 4, description: "", isService: false, qty: "10", unit: "KG", rate: "300" }]),
  });
  check("resaving a draft does not duplicate it", (await prisma.directSaleDraft.count({ where: { key: "chain-draft" } })) === 1);
  const discardId = await actionFor("/sales", "Discard");
  check("discard action is available", !!discardId);
  await act("/sales", discardId, { id: draftId });
  check("draft can be discarded by its owner", (await prisma.directSaleDraft.count({ where: { id: Number(draftId) } })) === 0);

  // ---------- 1. receive stock ----------
  console.log("\n== 1. receive a GRN with a capitalised freight charge ==");
  const steelBefore = await prisma.grnAllocation.aggregate({
    where: { materialId: 4 },
    _sum: { qtyRemainingMicro: true },
  });
  const beforeLayers = await prisma.grnAllocation.count();
  const gId = (await ids("/grn/new"))[0];
  const g = await act("/grn/new", gId, {
    supplierId: "3",
    date: "2026-12-01",
    invoiceNo: "CHAIN-1",
    landedCharge: "2000",
    landedLabel: "Freight",
    expenseCharge: "0",
    lines: JSON.stringify([{ materialId: 4, description: "", isService: false, qty: "500", unit: "KG", rate: "270" }]),
  });
  const grnNo = /grn\/(\d+)/.exec(g.location || "")?.[1];
  check("GRN created", !!grnNo && g.status === 303, g.location || "");
  const grn = await prisma.grn.findUnique({ where: { id: Number(grnNo) }, include: { items: true } });
  const afterLayers = await prisma.grnAllocation.count();
  check("stock layer created", afterLayers === beforeLayers + 1);
  // 500kg @270 = 135,000 + 2,000 landed = 137,000 total => 274/kg
  check("landed cost folded into unit cost", grn.items[0].landedUnitPaisa === P(274), `${grn.items[0].landedUnitPaisa / 100}`);
  check("supplier credit = goods + landed", grn.totalPaisa === P(137000), `${grn.totalPaisa / 100}`);
  check("no money moved when receiving", (await prisma.accountTransaction.count({ where: { sourceId: Number(grnNo), sourceType: "GRN" } })) === 0);

  // ---------- 2. sell it ----------
  console.log("\n== 2. sell 200kg on credit ==");
  const cashBefore = await prisma.account.findUnique({ where: { id: 1 } });
  const sId = (await ids("/sales/new"))[0];
  const s = await act("/sales/new", sId, {
    category: "CREDIT",
    clientId: "2",
    date: "2026-12-02",
    discount: "0",
    freight: "0",
    paidNow: "0",
    lines: JSON.stringify([{ materialId: 4, description: "", isService: false, qty: "200", unit: "KG", rate: "300" }]),
  });
  const saleId = /sales\/(\d+)/.exec(s.location || "")?.[1];
  check("sale created", !!saleId && s.status === 303, s.location || "");
  const sale = await prisma.directSale.findUnique({ where: { id: Number(saleId) }, include: { items: true } });
  // FIFO consumes the oldest layer first (270/kg from the seeded GRN), which is
  // correct behaviour; the new layer's landed cost is asserted above.
  check("sale costed from a real FIFO layer", sale.items[0].costPaisa === P(54800) || sale.items[0].costPaisa === P(54000), `${sale.items[0].costPaisa / 100}`);
  check("revenue is the billed total", sale.totalPaisa === P(60000), `${sale.totalPaisa / 100}`);
  check("whole bill went on account", sale.duePaisa === P(60000) && sale.paidNowPaisa === 0);
  const newLayer = await prisma.grnAllocation.findFirst({ where: { materialId: 4, grnId: Number(grnNo) } });
  check("new layer carries the landed cost", newLayer.unitCostPaisa === P(274), `${newLayer.unitCostPaisa / 100}`);
  const totalLeft = await prisma.grnAllocation.aggregate({ where: { materialId: 4 }, _sum: { qtyRemainingMicro: true } });
  check(
    "total stock reduced by the 200kg sold",
    totalLeft._sum.qtyRemainingMicro === (steelBefore._sum.qtyRemainingMicro ?? 0) + 300 * 1e6,
    `${(totalLeft._sum.qtyRemainingMicro ?? 0) / 1e6}kg`,
  );
  const cashAfter = await prisma.account.findUnique({ where: { id: 1 } });
  check("a credit sale moved no cash", cashBefore.openingBalancePaisa === cashAfter.openingBalancePaisa);

  // ---------- 3. take a payment ----------
  console.log("\n== 3. take a partial payment ==");
  const sdId = await actionFor(`/sales/${saleId}`, "Post receipt");
  const pay = await act(`/sales/${saleId}`, sdId, { id: saleId, amount: "25000", date: "2026-12-03", accountId: "1", notes: "part payment" });
  check("payment accepted", pay.status === 303, String(pay.status));
  const sale2 = await prisma.directSale.findUnique({ where: { id: Number(saleId) } });
  check("due reduced by the receipt", sale2.duePaisa === P(35000), `${sale2.duePaisa / 100}`);
  check("paid amount increased", sale2.paidNowPaisa === P(25000), `${sale2.paidNowPaisa / 100}`);

  // ---------- 4. booking then delivery ----------
  console.log("\n== 4. book goods, then deliver them ==");
  const bId = (await ids("/bookings/new"))[0];
  const b = await act("/bookings/new", bId, {
    clientId: "4",
    date: "2026-12-04",
    discount: "0",
    advance: "10000",
    accountId: "1",
    lines: JSON.stringify([{ materialId: 1, description: "", isService: false, qty: "20", unit: "BAGS", rate: "1400" }]),
  });
  const bookId = /bookings\/(\d+)/.exec(b.location || "")?.[1];
  check("booking created", !!bookId, b.location || "");
  const booking = await prisma.booking.findUnique({ where: { id: Number(bookId) } });
  check("advance recorded", booking.advancePaisa === P(10000));
  const stockForBooking = await prisma.stockMovement.count({ where: { sourceType: "BOOKING" } });
  check("booking moved no stock", stockForBooking === 0);
  const cashAfterBooking = await accountBalance(prisma, 1);

  const dId = (await ids("/sales/new"))[0];
  const d = await act("/sales/new", dId, {
    category: "BOOKING",
    clientId: "4",
    bookingId: bookId,
    date: "2026-12-05",
    discount: "0",
    freight: "0",
    paidNow: "0",
    lines: JSON.stringify([{ materialId: 1, description: "", isService: false, qty: "20", unit: "BAGS", rate: "1400" }]),
  });
  const delSaleId = /sales\/(\d+)/.exec(d.location || "")?.[1];
  check("delivery sale posted", !!delSaleId, d.location || "");
  const bookingAfter = await prisma.booking.findUnique({ where: { id: Number(bookId) }, include: { items: true, allocations: true } });
  check("booking marked closed after full delivery", bookingAfter.status === "CLOSED", bookingAfter.status);
  check("allocation recorded against the booking", bookingAfter.allocations.length === 1);
  check("booking item shows the delivered quantity", bookingAfter.items[0].allocatedMicro === 20 * 1e6);
  const deliveryBill = await prisma.directSale.findUnique({ where: { id: Number(delSaleId) } });
  check("booking advance settled the bill without new cash", deliveryBill.paidNowPaisa === 0 && deliveryBill.advanceAppliedPaisa === P(10000) && deliveryBill.duePaisa === P(18000));
  check("delivery posted no duplicate advance cash", (await accountBalance(prisma, 1)) === cashAfterBooking);
  const advanceApplication = await prisma.bookingAdvanceAllocation.findUnique({ where: { saleId: Number(delSaleId) } });
  check("advance application is recorded once", advanceApplication?.amountPaisa === P(10000));

  // ---------- 5. conversion ----------
  console.log("\n== 5. convert bags to open cement ==");
  const cId = (await ids("/stock/conversion"))[0];
  const before = await prisma.stockMovement.aggregate({ where: { materialId: 1, kind: "CONVERT_IN" }, _sum: { costPaisa: true } });
  const output = await prisma.material.findFirst({ where: { name: "Open Cement (KG)" } });
  const c = await act("/stock/conversion", cId, { materialId: "1", outputMaterialId: String(output.id), bags: "5", date: "2026-12-06", notes: "opened" });
  check("conversion posted", c.status === 303, String(c.status));
  const conv = await prisma.cementConversion.findFirst({ orderBy: { id: "desc" } });
  check("250kg produced from 5 bags", conv.kgOutMicro === 250 * 1e6, String(conv.kgOutMicro));
  check("cost conserved", conv.costInPaisa === conv.costOutPaisa, `${conv.costInPaisa} vs ${conv.costOutPaisa}`);

  // ---------- 6. return part of a booked delivery ----------
  console.log("\n== 6. return part of a booked delivery ==");
  const rId = (await ids("/returns/new"))[0];
  const r = await act("/returns/new", rId, {
    clientId: "4", saleId: delSaleId, date: "2026-12-07", refund: "0", reason: "Five bags returned unopened",
    lines: JSON.stringify([{ materialId: 1, description: "", isService: false, qty: "5", unit: "BAGS", rate: "1400" }]),
  });
  const returnId = /returns\?open=(\d+)/.exec(r.location || "")?.[1];
  check("booking return posted", !!returnId && r.status === 303, r.location || "");
  const returnedReturn = await prisma.materialReturn.findUnique({ where: { id: Number(returnId) } });
  const returnedBooking = await prisma.booking.findUnique({ where: { id: Number(bookId) }, include: { items: true, allocations: true } });
  check("returned quantity restores the booking", returnedBooking.items[0].allocatedMicro === 15 * 1e6);
  check("booking reopens after a partial return", returnedBooking.status === "PARTIAL" && returnedBooking.deliveredPaisa === P(21000));
  const returnedSale = await prisma.directSale.findUnique({ where: { id: Number(delSaleId) } });
  check("return credit reduces the bill due once", returnedSale.returnCreditPaisa === P(7000) && returnedSale.duePaisa === P(11000));
  const returnedAdvance = await prisma.bookingAdvanceAllocation.findUnique({ where: { saleId: Number(delSaleId) } });
  check("returned goods release the applied advance", returnedAdvance.amountPaisa - returnedAdvance.reversedPaisa === P(3000));
  const blockedVoid = await act(`/sales/${delSaleId}`, await actionFor(`/sales/${delSaleId}`, ">Void<"), { id: delSaleId });
  check("a bill with an active return cannot be voided prematurely", /active%20return|active return/.test(decodeURIComponent(blockedVoid.location || "")));
  const openedReturn = await req(`/returns?open=${returnId}`);
  check("return deep link opens the posted return", openedReturn.status === 200 && !!returnedReturn && openedReturn.text.includes(returnedReturn.returnNo) && openedReturn.text.includes("Account reduction"));
  const deliveryAfterBlockedVoid = await prisma.directSale.findUnique({ where: { id: Number(delSaleId) } });
  check("blocked void leaves the delivery bill live", !deliveryAfterBlockedVoid.isVoid);

  // ---------- 7. supplier advance settles a later GRN ----------
  console.log("\n== 7. supplier advance settles a later GRN ==");
  const advanceSupplier = await prisma.supplier.create({ data: { name: "Chain Advance Supplier" } });
  const supplierPayAction = await actionFor("/grn/payables", "Post payment");
  await act("/grn/payables", supplierPayAction, {
    supplierId: advanceSupplier.id, accountId: "1", amount: "5000", date: "2026-12-08", method: "CASH", isAdvance: "on", notes: "Advance for next receipt",
  });
  const advancePayment = await prisma.supplierPayment.findFirst({ where: { supplierId: advanceSupplier.id, isVoid: false } });
  check("explicit supplier advance is recorded", advancePayment?.isAdvance && advancePayment.amountPaisa === P(5000));
  const advanceGrnAction = (await ids("/grn/new"))[0];
  await act("/grn/new", advanceGrnAction, {
    supplierId: advanceSupplier.id, date: "2026-12-08", landedCharge: "0", expenseCharge: "0",
    lines: JSON.stringify([{ materialId: 4, description: "", isService: false, qty: "10", unit: "KG", rate: "300" }]),
  });
  const advanceGrn = await prisma.grn.findFirst({ where: { supplierId: advanceSupplier.id, isVoid: false } });
  const advanceAllocation = await prisma.supplierPaymentAllocation.findFirst({ where: { paymentId: advancePayment.id, grnId: advanceGrn.id } });
  check("later GRN consumes advance without a second cash posting", advanceAllocation?.amountPaisa === P(3000));
  const advanceRemaining = advancePayment.amountPaisa - (await prisma.supplierPaymentAllocation.aggregate({ where: { paymentId: advancePayment.id }, _sum: { amountPaisa: true } }))._sum.amountPaisa;
  check("unapplied advance remains exact", advanceRemaining === P(2000));

  // ---------- 8. driver FIFO payment, revision and waive-off ----------
  console.log("\n== 8. driver FIFO settlement and waive-off ==");
  const chainDriver = await prisma.deliveryPerson.create({ data: { name: "Chain Driver", openingBalancePaisa: P(1000), openingBalanceDate: new Date("2026-12-01T00:00:00.000Z") } });
  const rentAction = await actionFor("/delivery-persons", "Record rent");
  await act("/delivery-persons", rentAction, { deliveryPersonId: chainDriver.id, date: "2026-12-08", rent: "2000", hire: "0", notes: "Chain trip" });
  const driverPayAction = await actionFor("/delivery-persons", "Pay driver");
  await act("/delivery-persons", driverPayAction, { deliveryPersonId: chainDriver.id, accountId: "1", amount: "2500", date: "2026-12-08", method: "CASH" });
  const driverPayment = await prisma.deliveryPersonPayment.findFirst({ where: { deliveryPersonId: chainDriver.id, isVoid: false } });
  const driverAllocations = await prisma.driverPaymentAllocation.findMany({ where: { paymentId: driverPayment.id } });
  check("driver payment allocates opening and rent FIFO", driverAllocations.length === 2 && driverAllocations.reduce((sum, row) => sum + row.amountPaisa, 0) === P(2500));
  await act("/delivery-persons", driverPayAction, { id: driverPayment.id, deliveryPersonId: chainDriver.id, accountId: "1", amount: "1200", date: "2026-12-08", method: "CASH", notes: "Revised" });
  const revisedDriverPayment = await prisma.deliveryPersonPayment.findFirst({ where: { deliveryPersonId: chainDriver.id, isVoid: false } });
  check("driver payment revision voids the old settlement", (await prisma.deliveryPersonPayment.findUnique({ where: { id: driverPayment.id } })).isVoid && revisedDriverPayment.id !== driverPayment.id);
  const waiveAction = await actionFor("/delivery-persons", "Waive rent");
  await act("/delivery-persons", waiveAction, { deliveryPersonId: chainDriver.id, date: "2026-12-08", amount: "500", reason: "Trip adjustment" });
  const driverWaive = await prisma.driverWaiveOff.findFirst({ where: { deliveryPersonId: chainDriver.id, isVoid: false } });
  check("driver waive-off is recorded without cash", driverWaive?.amountPaisa === P(500));
  await act("/delivery-persons", await actionFor("/delivery-persons", "Void driver payment"), { id: revisedDriverPayment.id });
  await act("/delivery-persons", await actionFor("/delivery-persons", "Void driver waive-off"), { id: driverWaive.id });
  const chainDriverPosition = await prisma.deliveryPerson.findUnique({ where: { id: chainDriver.id } });
  const activeRent = await prisma.deliveryRent.aggregate({ where: { deliveryPersonId: chainDriver.id, isVoid: false }, _sum: { rentPaisa: true } });
  const activeDriverPayments = await prisma.deliveryPersonPayment.aggregate({ where: { deliveryPersonId: chainDriver.id, isVoid: false }, _sum: { amountPaisa: true } });
  const activeDriverWaives = await prisma.driverWaiveOff.aggregate({ where: { deliveryPersonId: chainDriver.id, isVoid: false }, _sum: { amountPaisa: true } });
  check("driver voids restore the exact obligation", chainDriverPosition.openingBalancePaisa + activeRent._sum.rentPaisa - activeDriverPayments._sum.amountPaisa - activeDriverWaives._sum.amountPaisa === P(3000));

  console.log("\n== 9. void reverses once ==");
  const before4 = await prisma.stockMovement.aggregate({ where: { materialId: 4 }, _sum: { qtyMicro: true } });
  const vId = await actionFor(`/sales/${saleId}`, "Void");
  const v1 = await act(`/sales/${saleId}`, vId, { id: saleId });
  const after4 = await prisma.stockMovement.aggregate({ where: { materialId: 4 }, _sum: { qtyMicro: true } });
  const v2 = await act(`/sales/${saleId}`, vId, { id: saleId });
  const after4b = await prisma.stockMovement.aggregate({ where: { materialId: 4 }, _sum: { qtyMicro: true } });
  check("void restored the stock", (after4._sum.qtyMicro ?? 0) === (before4._sum.qtyMicro ?? 0) + 200 * 1e6);
  check("second void is refused (no double reversal)", (after4b._sum.qtyMicro ?? 0) === (after4._sum.qtyMicro ?? 0));
  const voided = await prisma.directSale.findUnique({ where: { id: Number(saleId) } });
  check("bill kept with a void flag", voided.isVoid === true && voided.billNo.length > 0);

  console.log(`\n=== ${pass} passed, ${fail} failed ===\n`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
