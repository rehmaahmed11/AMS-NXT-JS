import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const P = (rupees: number) => Math.round(rupees * 100);
const M = (units: number) => Math.round(units * 1_000_000);
const day = (s: string) => new Date(s + "T00:00:00.000Z");

async function main() {
  const existing = await prisma.user.count();
  if (existing > 0) {
    console.log("Already seeded — skipping.");
    return;
  }

  // ── users ──
  const root = await prisma.user.create({
    data: {
      username: "admin",
      passwordHash: bcrypt.hashSync("admin123", 10),
      fullName: "Fazal Ahmed",
      role: "ROOT",
      perms: "{}",
    },
  });
  await prisma.user.create({
    data: {
      username: "counter",
      passwordHash: bcrypt.hashSync("counter123", 10),
      fullName: "Bilal Hussain",
      role: "USER",
      perms: JSON.stringify({
        dashboard: "read",
        clients: "write",
        suppliers: "read",
        materials: "read",
        grn: "write",
        sales: "write",
        bookings: "write",
        returns: "write",
        stock: "read",
        accounts: "write",
        payments: "write",
        cashflow: "write",
        reports: "read",
        bills: "write",
        collections: "write",
        tasker: "write",
      }),
    },
  });

  await prisma.settings.create({
    data: {
      id: 1,
      companyName: "Fazal Building Materials",
      tagline: "Cement · Sand · Steel · Bricks",
      address: "Main G.T. Road, Kharian, District Gujrat",
      phone: "053-1234567",
      phone2: "0300-1234567",
      ntn: "1234567-8",
    },
  });

  await prisma.schemaVersion.create({ data: { version: "6.0.0" } });
  await prisma.taskerSetting.create({ data: { id: 1 } });
  await prisma.dailyDbBackupSettings.create({ data: { id: 1 } });
  await prisma.rootBackupSettings.create({ data: { id: 1 } });

  // ── sidebar config ──
  await prisma.sidebarCategory.createMany({
    data: [
      { key: "home", label: "Overview", sortOrder: 1 },
      { key: "directories", label: "Directories", sortOrder: 2 },
      { key: "purchase", label: "Purchases", sortOrder: 3 },
      { key: "sales", label: "Sales", sortOrder: 4 },
      { key: "money", label: "Money", sortOrder: 5 },
      { key: "stock", label: "Inventory", sortOrder: 6 },
      { key: "collections", label: "Collections", sortOrder: 7 },
      { key: "reports", label: "Reports", sortOrder: 8 },
      { key: "admin", label: "Administration", sortOrder: 9 },
    ],
  });

  // ── categories ──
  const cementCat = await prisma.materialCategory.create({ data: { name: "Cement" } });
  const sandCat = await prisma.materialCategory.create({ data: { name: "Sand & Aggregate" } });
  const steelCat = await prisma.materialCategory.create({ data: { name: "Steel" } });
  const brickCat = await prisma.materialCategory.create({ data: { name: "Bricks & Blocks" } });

  await prisma.clientCategory.createMany({
    data: [{ name: "Contractor" }, { name: "Retail" }, { name: "Builder" }, { name: "Open Khata" }],
  });
  await prisma.accountCategory.createMany({
    data: [{ name: "Cash Drawer" }, { name: "Bank" }, { name: "Petty Cash" }],
  });

  // ── materials ──
  const opc = await prisma.material.create({
    data: {
      name: "OPC Cement (Bestway)",
      categoryId: cementCat.id,
      unit: "BAGS",
      defaultRatePaisa: P(1280),
      isBagConvertible: true,
      kgPerBag: 50,
    },
  });
  const sand = await prisma.material.create({
    data: { name: "Chenab Sand", categoryId: sandCat.id, unit: "TONS", defaultRatePaisa: P(14500) },
  });
  const crush = await prisma.material.create({
    data: { name: "Crush Stone 1/2\"", categoryId: sandCat.id, unit: "TONS", defaultRatePaisa: P(16800) },
  });
  const steel = await prisma.material.create({
    data: { name: "Steel Bar #4 (12mm)", categoryId: steelCat.id, unit: "KG", defaultRatePaisa: P(268) },
  });
  const bricks = await prisma.material.create({
    data: { name: "Red Brick A-Grade", categoryId: brickCat.id, unit: "PCS", defaultRatePaisa: P(18) },
  });

  await prisma.service.createMany({
    data: [
      { name: "Delivery to site", ratePaisa: P(3500) },
      { name: "Loading / unloading labour", ratePaisa: P(1800) },
      { name: "Block laying labour", ratePaisa: P(4500) },
    ],
  });

  // ── parties ──
  const clients = await Promise.all([
    prisma.client.create({
      data: {
        name: "Malik Construction Co.",
        phone: "0300-1112223",
        address: "Jalalpur Jattan Road, Kharian",
        openingBalancePaisa: P(48000),
        openingBalanceDate: day("2026-10-01"),
        createdBy: "admin",
      },
    }),
    prisma.client.create({
      data: {
        name: "Haji Rafiq Builders",
        phone: "0321-4455667",
        address: "Sarai Alamgir",
        openingBalancePaisa: 0,
        openingBalanceDate: day("2026-10-01"),
        createdBy: "admin",
      },
    }),
    prisma.client.create({
      data: {
        name: "Open Khata — Walk-in",
        phone: "",
        isOpenKhata: true,
        openingBalancePaisa: 0,
        createdBy: "admin",
      },
    }),
    prisma.client.create({
      data: {
        name: "Zubair Traders",
        phone: "0333-9988776",
        openingBalancePaisa: P(12500),
        openingBalanceDate: day("2026-11-01"),
        createdBy: "admin",
      },
    }),
  ]);

  const suppliers = await Promise.all([
    prisma.supplier.create({
      data: { name: "Bestway Cement Depot", phone: "051-5566778", openingBalancePaisa: P(120000), openingBalanceDate: day("2026-10-01"), createdBy: "admin" },
    }),
    prisma.supplier.create({
      data: { name: "Chenab Sand Suppliers", phone: "0302-7766554", openingBalancePaisa: 0, createdBy: "admin" },
    }),
    prisma.supplier.create({
      data: { name: "Mughal Steel House", phone: "0345-1199887", openingBalancePaisa: P(75000), openingBalanceDate: day("2026-10-15"), createdBy: "admin" },
    }),
  ]);

  const drivers = await Promise.all([
    prisma.deliveryPerson.create({ data: { name: "Nasar Ali", phone: "0300-5551112", vehicleNo: "LES-4471", openingBalancePaisa: 0 } }),
    prisma.deliveryPerson.create({ data: { name: "Sheraz Khan", phone: "0313-8882229", vehicleNo: "GJT-9902", openingBalancePaisa: P(4000), openingBalanceDate: day("2026-11-01") } }),
  ]);

  // ── accounts ──
  const cash = await prisma.account.create({
    data: { name: "Main Cash Drawer", kind: "CASH", openingBalancePaisa: P(250000), openingBalanceDate: day("2026-10-01") },
  });
  const bank = await prisma.account.create({
    data: { name: "Meezan Bank — 0123", kind: "BANK", number: "0123456789012", openingBalancePaisa: P(850000), openingBalanceDate: day("2026-10-01") },
  });

  // ── cash flow categories ──
  const cfRent = await prisma.cashFlowCategory.create({ data: { name: "Shop Rent", direction: "OUT" } });
  const cfUtil = await prisma.cashFlowCategory.create({ data: { name: "Utilities", direction: "OUT" } });
  await prisma.cashFlowCategory.create({ data: { name: "Salary", direction: "OUT" } });
  const cfOtherIn = await prisma.cashFlowCategory.create({ data: { name: "Other Income", direction: "IN" } });

  // ── GRN #1: cement ──
  const grn1Total = P(1280) * 200;
  const grn1 = await prisma.grn.create({
    data: {
      grnNo: "GRN-2026-000001",
      date: day("2026-11-05"),
      supplierId: suppliers[0].id,
      invoiceNo: "BST-88421",
      vehicleNo: "LES-4471",
      subtotalPaisa: grn1Total,
      landedPaisa: P(9000),
      expensePaisa: P(2500),
      totalPaisa: grn1Total + P(9000),
      createdBy: "admin",
    },
  });
  const grn1Item = await prisma.grnItem.create({
    data: {
      grnId: grn1.id,
      materialId: opc.id,
      qtyMicro: M(200),
      unit: "BAGS",
      ratePaisa: P(1280),
      amountPaisa: grn1Total,
      landedUnitPaisa: P(1280) + Math.round(P(9000) / 200),
    },
  });
  await prisma.grnCharge.create({
    data: { grnId: grn1.id, kind: "LANDED", label: "Freight to store", amountPaisa: P(9000) },
  });
  await prisma.grnCharge.create({
    data: { grnId: grn1.id, kind: "EXPENSE", label: "Unloading labour", amountPaisa: P(2500), paidNow: true, accountId: cash.id },
  });

  const landedUnit1 = P(1280) + Math.round(P(9000) / 200); // 1280 + 45 = 1325 rupees

  await prisma.grnAllocation.create({
    data: {
      grnId: grn1.id,
      grnItemId: grn1Item.id,
      materialId: opc.id,
      unit: "BAGS",
      qtyInMicro: M(200),
      qtyRemainingMicro: M(200),
      unitCostPaisa: landedUnit1,
      createdAt: day("2026-11-05"),
    },
  });
  await prisma.stockMovement.create({
    data: {
      date: day("2026-11-05"),
      materialId: opc.id,
      qtyMicro: M(200),
      unit: "BAGS",
      kind: "GRN",
      sourceType: "GRN",
      sourceId: grn1.id,
      ratePaisa: landedUnit1,
      costPaisa: landedUnit1 * 200,
    },
  });
  await prisma.billCounter.create({ data: { namespace: "GRN-2026", lastNo: 1 } });

  // expense posting for the non-capitalised charge
  await prisma.accountTransaction.create({
    data: {
      accountId: cash.id,
      date: day("2026-11-05"),
      amountPaisa: P(2500),
      direction: "OUT",
      method: "CASH",
      partyType: "SUPPLIER",
      partyId: suppliers[0].id,
      sourceType: "GRN_EXPENSE",
      sourceId: grn1.id,
      notes: "Unloading labour — expensed at receipt",
      createdBy: "admin",
    },
  });

  // ── GRN #2: sand + steel ──
  const sandAmt = P(14500) * 3; // 3 tons
  const steelAmt = P(268) * 1500; // 1500 kg
  const grn2Sub = sandAmt + steelAmt;
  const grn2 = await prisma.grn.create({
    data: {
      grnNo: "GRN-2026-000002",
      date: day("2026-11-12"),
      supplierId: suppliers[1].id,
      invoiceNo: "CHB-1204",
      subtotalPaisa: grn2Sub,
      landedPaisa: P(6000),
      expensePaisa: 0,
      totalPaisa: grn2Sub + P(6000),
      createdBy: "admin",
    },
  });
  const g2i1 = await prisma.grnItem.create({
    data: { grnId: grn2.id, materialId: sand.id, qtyMicro: M(3), unit: "TONS", ratePaisa: P(14500), amountPaisa: sandAmt, landedUnitPaisa: P(14500) + 1000 },
  });
  const g2i2 = await prisma.grnItem.create({
    data: { grnId: grn2.id, materialId: steel.id, qtyMicro: M(1500), unit: "KG", ratePaisa: P(268), amountPaisa: steelAmt, landedUnitPaisa: P(268) + 2 },
  });
  await prisma.grnCharge.create({
    data: { grnId: grn2.id, kind: "LANDED", label: "Truck freight", amountPaisa: P(6000) },
  });

  for (const [item, qty, cost, dt] of [
    [g2i1, 3, P(15500), "2026-11-12"],
    [g2i2, 1500, P(270), "2026-11-12"],
  ] as const) {
    await prisma.grnAllocation.create({
      data: {
        grnId: grn2.id,
        grnItemId: (item as { id: number }).id,
        materialId: (item as { materialId: number }).materialId,
        unit: (item as { id: number }).id === g2i1.id ? "TONS" : "KG",
        qtyInMicro: M(qty as number),
        qtyRemainingMicro: M(qty as number),
        unitCostPaisa: cost as number,
        createdAt: day(dt),
      },
    });
  }
  await prisma.stockMovement.createMany({
    data: [
      { date: day("2026-11-12"), materialId: sand.id, qtyMicro: M(3), unit: "TONS", kind: "GRN", sourceType: "GRN", sourceId: grn2.id, ratePaisa: P(15500), costPaisa: P(15500) * 3 },
      { date: day("2026-11-12"), materialId: steel.id, qtyMicro: M(1500), unit: "KG", kind: "GRN", sourceType: "GRN", sourceId: grn2.id, ratePaisa: P(270), costPaisa: P(270) * 1500 },
    ],
  });
  await prisma.billCounter.update({ where: { namespace: "GRN-2026" }, data: { lastNo: 2 } });

  // ── Sale #1: cash sale ──
  const s1Items = [
    { materialId: opc.id, qty: 40, unit: "BAGS", rate: P(1400), cost: landedUnit1 },
  ];
  let s1Sub = 0;
  let s1Cost = 0;
  for (const it of s1Items) {
    s1Sub += it.rate * it.qty;
    s1Cost += it.cost * it.qty;
  }
  const sale1 = await prisma.directSale.create({
    data: {
      billNo: "SALE-2026-000001",
      date: day("2026-11-18"),
      category: "CASH",
      clientId: clients[0].id,
      clientName: "Malik Construction Co.",
      subtotalPaisa: s1Sub,
      totalPaisa: s1Sub,
      paidNowPaisa: s1Sub,
      duePaisa: 0,
      costPaisa: s1Cost,
      createdBy: "admin",
    },
  });
  await prisma.directSaleItem.create({
    data: { saleId: sale1.id, materialId: opc.id, qtyMicro: M(40), unit: "BAGS", ratePaisa: P(1400), amountPaisa: P(1400) * 40, costPaisa: landedUnit1 * 40 },
  });

  // FIFO consumption of 40 bags
  await prisma.grnAllocation.update({ where: { id: 1 }, data: { qtyRemainingMicro: { decrement: M(40) } } });
  await prisma.stockMovement.create({
    data: { date: day("2026-11-18"), materialId: opc.id, qtyMicro: -M(40), unit: "BAGS", kind: "SALE", sourceType: "SALE", sourceId: sale1.id, ratePaisa: landedUnit1, costPaisa: landedUnit1 * 40 },
  });
  await prisma.accountTransaction.create({
    data: { accountId: cash.id, date: day("2026-11-18"), amountPaisa: P(1400) * 40, direction: "IN", method: "CASH", partyType: "CLIENT", partyId: clients[0].id, sourceType: "SALE", sourceId: sale1.id, reference: "SALE-2026-000001", createdBy: "admin" },
  });

  // ── Sale #2: credit sale with partial payment ──
  const s2Qty = M(1500);
  const s2Amt = P(285) * 1500 + P(17000) * 1;
  const s2Cost = P(270) * 1500 + P(15500) * 1;
  const sale2 = await prisma.directSale.create({
    data: {
      billNo: "SALE-2026-000002",
      date: day("2026-11-22"),
      category: "CREDIT",
      clientId: clients[1].id,
      clientName: "Haji Rafiq Builders",
      subtotalPaisa: s2Amt,
      freightPaisa: P(3500),
      totalPaisa: s2Amt + P(3500),
      paidNowPaisa: P(200000),
      duePaisa: s2Amt + P(3500) - P(200000),
      costPaisa: s2Cost,
      deliveryPersonId: drivers[0].id,
      vehicleNo: "LES-4471",
      createdBy: "admin",
    },
  });
  await prisma.directSaleItem.createMany({
    data: [
      { saleId: sale2.id, materialId: steel.id, qtyMicro: s2Qty, unit: "KG", ratePaisa: P(285), amountPaisa: P(285) * 1500, costPaisa: P(270) * 1500 },
      { saleId: sale2.id, materialId: crush.id, qtyMicro: M(1), unit: "TONS", ratePaisa: P(17000), amountPaisa: P(17000), costPaisa: P(15500) },
    ],
  });
  await prisma.stockMovement.createMany({
    data: [
      { date: day("2026-11-22"), materialId: steel.id, qtyMicro: -s2Qty, unit: "KG", kind: "SALE", sourceType: "SALE", sourceId: sale2.id, ratePaisa: P(270), costPaisa: P(270) * 1500 },
      { date: day("2026-11-22"), materialId: crush.id, qtyMicro: -M(1), unit: "TONS", kind: "SALE", sourceType: "SALE", sourceId: sale2.id, ratePaisa: P(15500), costPaisa: P(15500) },
    ],
  });
  await prisma.accountTransaction.create({
    data: { accountId: cash.id, date: day("2026-11-22"), amountPaisa: P(200000), direction: "IN", method: "CASH", partyType: "CLIENT", partyId: clients[1].id, sourceType: "SALE", sourceId: sale2.id, reference: "SALE-2026-000002", createdBy: "admin" },
  });
  await prisma.billCounter.create({ data: { namespace: "SALE-2026", lastNo: 2 } });

  // ── Booking ──
  const bTotal = P(1400) * 100;
  const booking = await prisma.booking.create({
    data: {
      bookingNo: "BOOK-2026-000001",
      date: day("2026-11-25"),
      clientId: clients[3].id,
      subtotalPaisa: bTotal,
      totalPaisa: bTotal,
      advancePaisa: P(50000),
      status: "OPEN",
      notes: "Advance taken, delivery after 5 days",
      createdBy: "admin",
    },
  });
  await prisma.bookingItem.create({
    data: { bookingId: booking.id, materialId: opc.id, qtyMicro: M(100), unit: "BAGS", ratePaisa: P(1400), amountPaisa: bTotal },
  });
  await prisma.billCounter.create({ data: { namespace: "BOOK-2026", lastNo: 1 } });
  // advance is cash IN but NOT revenue and NOT stock out
  await prisma.accountTransaction.create({
    data: { accountId: cash.id, date: day("2026-11-25"), amountPaisa: P(50000), direction: "IN", method: "CASH", partyType: "CLIENT", partyId: clients[3].id, sourceType: "BOOKING", sourceId: booking.id, reference: "BOOK-2026-000001", notes: "Advance — liability, not revenue", createdBy: "admin" },
  });

  // ── supplier payment ──
  await prisma.supplierPayment.create({
    data: { supplierId: suppliers[0].id, grnId: grn1.id, date: day("2026-11-20"), amountPaisa: P(150000), method: "BANK", accountId: bank.id, reference: "FT-9921", createdBy: "admin" },
  });
  await prisma.accountTransaction.create({
    data: { accountId: bank.id, date: day("2026-11-20"), amountPaisa: P(150000), direction: "OUT", method: "BANK", partyType: "SUPPLIER", partyId: suppliers[0].id, sourceType: "SUPPLIER_PAYMENT", sourceId: grn1.id, reference: "FT-9921", createdBy: "admin" },
  });

  // ── operating expenses ──
  const cf1 = await prisma.cashFlowEntry.create({
    data: { date: day("2026-11-01"), categoryId: cfRent.id, amountPaisa: P(45000), accountId: cash.id, method: "CASH", description: "Shop rent November", createdBy: "admin" },
  });
  await prisma.accountTransaction.create({
    data: { accountId: cash.id, date: day("2026-11-01"), amountPaisa: P(45000), direction: "OUT", method: "CASH", partyType: "CASHFLOW", sourceType: "CASHFLOW", sourceId: cf1.id, notes: "Shop rent November", createdBy: "admin" },
  });
  const cf2 = await prisma.cashFlowEntry.create({
    data: { date: day("2026-11-08"), categoryId: cfUtil.id, amountPaisa: P(12800), accountId: cash.id, method: "CASH", description: "Electricity bill", createdBy: "admin" },
  });
  await prisma.accountTransaction.create({
    data: { accountId: cash.id, date: day("2026-11-08"), amountPaisa: P(12800), direction: "OUT", method: "CASH", partyType: "CASHFLOW", sourceType: "CASHFLOW", sourceId: cf2.id, notes: "Electricity bill", createdBy: "admin" },
  });
  void cfOtherIn;

  // ── tasker ──
  const t1 = await prisma.taskerTask.create({
    data: {
      taskNo: "TASK-2026-000001",
      title: "Deliver 60 bags OPC to Malik site",
      description: "Site at Jalalpur Road, gate 3. Call before arrival.",
      clientId: clients[0].id,
      assignee: "Nasar Ali",
      status: "LOADED",
      priority: "HIGH",
      vehicleNo: "LES-4471",
      noteDeadlineAt: day("2026-12-08"),
      deliveryDeadlineAt: day("2026-12-09"),
      createdBy: "admin",
    },
  });
  await prisma.taskerItem.create({ data: { taskId: t1.id, materialId: opc.id, qtyMicro: M(60), unit: "BAGS" } });
  await prisma.taskerEvent.createMany({
    data: [
      { taskId: t1.id, action: "CREATE", toStatus: "NEW", username: "admin" },
      { taskId: t1.id, action: "NOTE", fromStatus: "NEW", toStatus: "NOTED", username: "admin", note: "Confirmed with driver" },
      { taskId: t1.id, action: "LOAD", fromStatus: "NOTED", toStatus: "LOADED", username: "admin", note: "Loaded on LES-4471" },
    ],
  });
  await prisma.billCounter.create({ data: { namespace: "TASK-2026", lastNo: 1 } });

  // ── payment promise ──
  const pp = await prisma.paymentPromise.create({
    data: { clientId: clients[1].id, amountPaisa: P(100000), dueAt: day("2026-12-12"), status: "OPEN", notes: "Promised after steel bill", createdBy: "admin" },
  });
  await prisma.paymentPromiseEvent.create({
    data: { promiseId: pp.id, action: "CREATE", username: "admin", detail: "{}" },
  });

  // ── follow up ──
  const tab = await prisma.clientFollowupTab.create({
    data: { name: "Hot Leads", nameKey: "hot leads", slug: "hot-leads", sortOrder: 1, isPrivate: true, allowlist: JSON.stringify(["admin"]) },
  });
  await prisma.clientFollowupNote.create({
    data: { tabId: tab.id, clientId: clients[3].id, clientName: "Zubair Traders", body: "Asked for 200 bags rate — quoted 1380/bag for bulk.", outcome: "Callback Friday", addedBy: "admin" },
  });
  await prisma.followUpReminder.create({
    data: { clientId: clients[1].id, clientName: "Haji Rafiq Builders", dueAt: day("2026-12-10"), note: "Chase outstanding after promise date", createdBy: "admin" },
  });

  // ── audit trail touches ──
  await prisma.auditLog.createMany({
    data: [
      { username: "admin", module: "grn", action: "CREATE", entityType: "Grn", entityId: grn1.id, detail: JSON.stringify({ grnNo: grn1.grnNo }) },
      { username: "admin", module: "sales", action: "CREATE", entityType: "DirectSale", entityId: sale1.id, detail: JSON.stringify({ billNo: sale1.billNo }) },
      { username: "admin", module: "sales", action: "CREATE", entityType: "DirectSale", entityId: sale2.id, detail: JSON.stringify({ billNo: sale2.billNo }) },
    ],
  });

  // ── pending bills ──
  await prisma.pendingBill.createMany({
    data: [
      { entrySeq: 1, billKind: "SALE", sourceModule: "sales", sourceTable: "direct_sale", sourceId: sale1.id, sourceBillNo: sale1.billNo, transactionType: "CASH", amountPaisa: sale1.totalPaisa, status: "PENDING" },
      { entrySeq: 2, billKind: "SALE", sourceModule: "sales", sourceTable: "direct_sale", sourceId: sale2.id, sourceBillNo: sale2.billNo, transactionType: "CREDIT", amountPaisa: sale2.totalPaisa, status: "PENDING" },
    ],
  });

  void root;
  void bricks;
  console.log("Seeded.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
