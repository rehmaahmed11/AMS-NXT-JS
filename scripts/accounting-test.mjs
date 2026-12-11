// Accounting invariants that need writes: paired reconciliation, late-posting
// resynchronisation, user-scoped replay/drafts and the shared P&L projection.
import { createLocalClient } from "../lib/prisma-client.ts";
import { accountBalance, driverBalance, postMoney } from "../lib/ledger.ts";
import { applySupplierAdvancesTx, grnPaidTx, supplierAdvanceAvailableTx, supplierOutstandingTx } from "../lib/supplier-ledger.ts";
import { allocateDriverSettlementTx, driverBalanceTx } from "../lib/driver-ledger.ts";
import { postCounterAdjustment } from "../lib/reconciliation.ts";
import { bookingAdvanceAvailable, refreshBookingStatus } from "../lib/booking-ledger.ts";
import { priorReplay } from "../lib/replay.ts";
import { profitAndLoss } from "../lib/pnl.ts";

const prisma = createLocalClient();
const P = (rupees) => Math.round(rupees * 100);
let pass = 0, fail = 0;
const check = (name, condition, detail = "") => {
  if (condition) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${detail}`); }
};

async function totalCompanyMoney() {
  const accounts = await prisma.account.findMany();
  let total = 0;
  for (const account of accounts) total += await accountBalance(prisma, account.id);
  return total;
}

async function main() {
  console.log("\n== paired daily reconciliation ==");
  const baseline = await totalCompanyMoney();
  const day = new Date("2026-01-10T00:00:00.000Z");
  const account = await prisma.account.create({
    data: { name: "ZZ Reconciliation Cash", kind: "CASH", openingBalancePaisa: P(1000), openingBalanceDate: day },
  });
  await prisma.cashDayAccountPosition.create({
    data: { positionDate: day, accountId: account.id, expectedPaisa: P(1000), countedPaisa: P(900), differencePaisa: P(-100), isLocked: true },
  });
  const difference = await prisma.cashDayDifference.create({
    data: { positionDate: day, accountId: account.id, kind: "SHORT", amountPaisa: P(100), status: "OPEN" },
  });
  const posted = await prisma.$transaction(async (tx) => {
    const legs = await postCounterAdjustment(tx, {
      accountId: account.id, date: day, differencePaisa: P(-100), sourceType: "CASH_DIFF", sourceId: difference.id,
    });
    await tx.cashDayDifference.update({
      where: { id: difference.id },
      data: {
        status: "POSTED", postedOutTxId: legs.accountTxId, resolutionInTxId: legs.counterTxId,
      },
    });
    return legs;
  });
  check("operating account aligns to counted cash", (await accountBalance(prisma, account.id)) === P(900));
  check("paired transfer preserves total company money", (await totalCompanyMoney()) === baseline + P(1000));
  const pair = await prisma.accountTransaction.findMany({ where: { sourceType: "CASH_DIFF", sourceId: difference.id, isVoid: false } });
  check("daily difference has exactly two active legs", pair.length === 2);
  check("daily legs have equal value", pair.reduce((sum, row) => sum + (row.direction === "IN" ? row.amountPaisa : -row.amountPaisa), 0) === 0);
  const counter = await prisma.account.findUnique({ where: { id: pair.find((row) => row.accountId !== account.id).accountId } });
  check("counter account is reserved", counter.role === "COUNTER_LESS");

  console.log("\n== late postings resynchronise saved counts ==");
  await prisma.$transaction(async (tx) => {
    await postMoney(tx, { accountId: account.id, date: day, amountPaisa: P(50), direction: "IN", sourceType: "TEST" });
  });
  check("late receipt keeps the physical count aligned", (await accountBalance(prisma, account.id)) === P(900));
  check("late resync preserves total company money", (await totalCompanyMoney()) === baseline + P(1050));
  const activeDifferences = await prisma.cashDayDifference.findMany({ where: { accountId: account.id, positionDate: day, status: "POSTED" } });
  check("only one current correction remains", activeDifferences.length === 1 && activeDifferences[0].amountPaisa === P(150));
  const oldDifference = await prisma.cashDayDifference.findUnique({ where: { id: difference.id } });
  check("superseded correction remains in history as reversed", oldDifference.status === "REVERSED");

  console.log("\n== user-scoped replay and drafts ==");
  await prisma.requestReplay.deleteMany({ where: { scope: "test", payloadHash: "same" } });
  await prisma.directSaleDraft.deleteMany({ where: { key: "same-key" } });
  await prisma.booking.deleteMany({ where: { bookingNo: "ZZ-LEGACY" } });
  await prisma.requestReplay.createMany({ data: [
    { username: "zz-user-a", scope: "test", payloadHash: "same", resultType: "Test", resultId: 1 },
    { username: "zz-user-b", scope: "test", payloadHash: "same", resultType: "Test", resultId: 2 },
  ] });
  check("identical payloads are independent across users", (await prisma.requestReplay.count({ where: { scope: "test", payloadHash: "same" } })) === 2);
  await prisma.directSaleDraft.createMany({ data: [
    { createdBy: "zz-user-a", key: "same-key", payload: "[]" },
    { createdBy: "zz-user-b", key: "same-key", payload: "[]" },
  ] });
  check("draft keys are independent across users", (await prisma.directSaleDraft.count({ where: { key: "same-key" } })) === 2);
  await prisma.requestReplay.updateMany({ where: { username: "zz-user-a", scope: "test", payloadHash: "same" }, data: { createdAt: new Date(Date.now() - 10 * 60_000) } });
  await prisma.$transaction(async (tx) => {
    const expired = await priorReplay(tx, "zz-user-a", "test", "same");
    check("expired replay rows do not block a resubmission", expired === null);
    await tx.requestReplay.create({ data: { username: "zz-user-a", scope: "test", payloadHash: "same", resultType: "Test", resultId: 3 } });
  });
  check("a fresh identical payload can be recorded after expiry", (await prisma.requestReplay.count({ where: { username: "zz-user-a", scope: "test", payloadHash: "same" } })) === 1);


  console.log("\n== supplier advances ==");
  const advanceSupplier = await prisma.supplier.create({ data: { name: "ZZ Advance Supplier" } });
  const advancePayment = await prisma.supplierPayment.create({ data: { supplierId: advanceSupplier.id, date: day, amountPaisa: P(5000), isAdvance: true } });
  const advanceGrn1 = await prisma.grn.create({ data: { grnNo: "ZZ-ADV-1", supplierId: advanceSupplier.id, date: day, totalPaisa: P(3000) } });
  const applied1 = await applySupplierAdvancesTx(prisma, advanceSupplier.id, advanceGrn1.id, advanceGrn1.totalPaisa);
  check("supplier advance settles a later GRN without new cash", applied1 === P(3000) && await grnPaidTx(prisma, advanceGrn1.id) === P(3000));
  check("unapplied supplier advance remains visible", await supplierAdvanceAvailableTx(prisma, advanceSupplier.id) === P(2000));
  check("advance does not become a negative payable", await supplierOutstandingTx(prisma, advanceSupplier.id) === 0);
  const advanceGrn2 = await prisma.grn.create({ data: { grnNo: "ZZ-ADV-2", supplierId: advanceSupplier.id, date: day, totalPaisa: P(1000) } });
  await applySupplierAdvancesTx(prisma, advanceSupplier.id, advanceGrn2.id, advanceGrn2.totalPaisa);
  check("advance allocation is oldest-first and exact", await supplierAdvanceAvailableTx(prisma, advanceSupplier.id) === P(1000));

  console.log("\n== driver FIFO settlements and waive-offs ==");
  const scratchDriver = await prisma.deliveryPerson.create({ data: { name: "ZZ Driver", openingBalancePaisa: P(1000), openingBalanceDate: day } });
  const rent1 = await prisma.deliveryRent.create({ data: { deliveryPersonId: scratchDriver.id, date: day, rentPaisa: P(2000) } });
  const rent2 = await prisma.deliveryRent.create({ data: { deliveryPersonId: scratchDriver.id, date: day, rentPaisa: P(3000) } });
  check("driver balance includes opening and active rent", await driverBalanceTx(prisma, scratchDriver.id) === P(6000));
  const driverPayment = await prisma.deliveryPersonPayment.create({ data: { deliveryPersonId: scratchDriver.id, date: day, amountPaisa: P(2500) } });
  const driverAllocationRows = await allocateDriverSettlementTx(prisma, { deliveryPersonId: scratchDriver.id, amountPaisa: P(2500), paymentId: driverPayment.id, excludePaymentId: driverPayment.id });
  check("driver payment allocates oldest obligations first", driverAllocationRows === 2 && await driverBalanceTx(prisma, scratchDriver.id) === P(3500));
  const driverWaive = await prisma.driverWaiveOff.create({ data: { deliveryPersonId: scratchDriver.id, date: day, amountPaisa: P(500), reason: "Trip adjustment" } });
  await allocateDriverSettlementTx(prisma, { deliveryPersonId: scratchDriver.id, amountPaisa: P(500), waiveOffId: driverWaive.id });
  check("driver waive-off reduces rent without cash", await driverBalanceTx(prisma, scratchDriver.id) === P(3000));
  let overSettlementBlocked = false;
  try { await allocateDriverSettlementTx(prisma, { deliveryPersonId: scratchDriver.id, amountPaisa: P(3001), paymentId: driverPayment.id, excludePaymentId: driverPayment.id }); }
  catch { overSettlementBlocked = true; }
  check("driver settlement cannot create a credit", overSettlementBlocked);
  await prisma.driverWaiveOff.update({ where: { id: driverWaive.id }, data: { isVoid: true } });
  await prisma.driverWaiveAllocation.deleteMany({ where: { waiveOffId: driverWaive.id } });
  check("voiding a driver waive-off restores the obligation", await driverBalanceTx(prisma, scratchDriver.id) === P(3500));
  await prisma.deliveryPersonPayment.update({ where: { id: driverPayment.id }, data: { isVoid: true } });
  await prisma.driverPaymentAllocation.deleteMany({ where: { paymentId: driverPayment.id } });
  check("voiding a driver payment restores the obligation", await driverBalanceTx(prisma, scratchDriver.id) === P(6000));

  console.log("\n== booking and reporting projections ==");
  check("booking advance is capped by unfulfilled value", bookingAdvanceAvailable({ totalPaisa: P(1000), advancePaisa: P(1200), deliveredPaisa: P(250) }) === P(750));
  check("earned advance is not offered again", bookingAdvanceAvailable({ totalPaisa: P(1000), advancePaisa: P(1200), deliveredPaisa: P(900) }) === P(100));
  const legacyBooking = await prisma.booking.create({
    data: { bookingNo: "ZZ-LEGACY", date: day, clientId: 1, totalPaisa: P(1000), advancePaisa: P(100), status: "PARTIAL", deliveredPaisa: P(500) },
  });
  await prisma.bookingItem.create({
    data: { bookingId: legacyBooking.id, materialId: 1, qtyMicro: 10000000, allocatedMicro: 5000000, unit: "BAGS", ratePaisa: P(100), amountPaisa: P(1000) },
  });
  await refreshBookingStatus(prisma, legacyBooking.id);
  const preservedLegacy = await prisma.booking.findUnique({ where: { id: legacyBooking.id } });
  check("legacy bookings without allocations keep their progress", preservedLegacy.status === "PARTIAL" && preservedLegacy.deliveredPaisa === P(500));

  const pnl = await profitAndLoss(new Date("2026-10-01T00:00:00.000Z"), new Date("2026-12-31T23:59:59.999Z"));
  check("P&L gross-to-net formula is exact", pnl.formulaCheck === 0, String(pnl.formulaCheck));
  check("P&L does not subtract discounts twice", pnl.netRevenue === pnl.billedNet - pnl.returnCredits);
  const driver = await prisma.deliveryPerson.findFirst({ where: { openingBalanceDate: { not: null } } });
  if (driver) check("driver opening balance respects its date", (await driverBalance(driver.id, new Date(driver.openingBalanceDate.getTime() - 1))) === 0);

  // cleanup scratch data
  await prisma.stockMovement.deleteMany({ where: { sourceType: "TEST", sourceId: { in: [difference.id] } } });
  await prisma.cashDayDifference.deleteMany({ where: { accountId: account.id } });
  await prisma.cashDayAccountPosition.deleteMany({ where: { accountId: account.id } });
  await prisma.accountTransaction.deleteMany({ where: { OR: [{ accountId: account.id }, { accountId: counter.id }] } });
  await prisma.account.deleteMany({ where: { id: { in: [account.id, counter.id] } } });
  await prisma.requestReplay.deleteMany({ where: { scope: "test", payloadHash: "same" } });
  await prisma.directSaleDraft.deleteMany({ where: { key: "same-key" } });
  await prisma.booking.deleteMany({ where: { id: legacyBooking.id } });
  await prisma.driverPaymentAllocation.deleteMany({ where: { paymentId: driverPayment.id } });
  await prisma.driverWaiveAllocation.deleteMany({ where: { waiveOffId: driverWaive.id } });
  await prisma.driverWaiveOff.deleteMany({ where: { id: driverWaive.id } });
  await prisma.deliveryPersonPayment.deleteMany({ where: { id: driverPayment.id } });
  await prisma.deliveryRent.deleteMany({ where: { id: { in: [rent1.id, rent2.id] } } });
  await prisma.deliveryPerson.deleteMany({ where: { id: scratchDriver.id } });
  await prisma.supplierPaymentAllocation.deleteMany({ where: { paymentId: advancePayment.id } });
  await prisma.supplierPayment.deleteMany({ where: { id: advancePayment.id } });
  await prisma.grn.deleteMany({ where: { id: { in: [advanceGrn1.id, advanceGrn2.id] } } });
  await prisma.supplier.deleteMany({ where: { id: advanceSupplier.id } });
  console.log("  info  scratch data cleaned up");

  console.log(`\n=== ${pass} passed, ${fail} failed ===\n`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
