// Atomic transaction layer tests: the synthetic client over the batch-atomic
// adapter, run against BOTH backends — local libsql (the Node/CI path) and a
// fake D1 binding backed by libsql (the Cloudflare path).
// Usage: node scripts/d1-atomic-test.mjs
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { PrismaClient } from "@prisma/client";
import { createAtomicAdapterFactory } from "../lib/batch-adapter.ts";
import { wrapAtomicClient } from "../lib/synthetic-tx.ts";

// ---------- Fake D1 binding (Cloudflare path) ----------
class FakeStatement {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new FakeStatement(this.db, this.sql, args); }
  async run() {
    const r = await this.db.execute({ sql: this.sql, args: this.args });
    return { success: true, results: [], meta: { changes: r.rowsAffected, last_row_id: Number(r.lastInsertRowid ?? 0), duration: 0, rows_read: 0, rows_written: r.rowsAffected, size_after: 0, changed_db: true } };
  }
  async raw(opts = {}) {
    const r = await this.db.execute({ sql: this.sql, args: this.args });
    const rows = r.rows.map((row) => r.columns.map((c) => row[c]));
    if (opts.columnNames) return [r.columns, ...rows];
    return rows;
  }
}
class FakeD1 {
  constructor(db) { this.db = db; }
  prepare(sql) { return new FakeStatement(this.db, sql); }
  async batch(statements) {
    const tx = await this.db.transaction("write");
    try {
      const out = [];
      for (const s of statements) {
        const r = await tx.execute({ sql: s.sql, args: s.args });
        out.push({ success: true, results: [], meta: { changes: r.rowsAffected, last_row_id: Number(r.lastInsertRowid ?? 0) } });
      }
      await tx.commit();
      return out;
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
  async exec(script) { await this.db.executeMultiple(script); }
}

// ---------- harness ----------
const migrationsDir = path.resolve("prisma/d1");
const migrations = (await fs.promises.readdir(migrationsDir))
  .filter((name) => /^\d+.*\.sql$/.test(name))
  .sort()
  .map((name) => fs.readFileSync(path.join(migrationsDir, name), "utf8"));

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${detail}`); }
};

async function freshDb(file) {
  for (const suffix of ["", "-shm", "-wal"]) fs.rmSync(file + suffix, { force: true });
  const client = createClient({ url: `file:${file}` });
  for (const sql of migrations) await client.executeMultiple(sql);
  return client;
}

function makeClient(kind, file) {
  const adapter = kind === "d1"
    ? createAtomicAdapterFactory({ kind: "d1", db: new FakeD1(createClient({ url: `file:${file}` })) })
    : createAtomicAdapterFactory({ kind: "libsql", url: `file:${file}` });
  return wrapAtomicClient(new PrismaClient({ adapter, log: [] }));
}

async function suite(kind, file) {
  console.log(`\n===== backend: ${kind} =====`);
  const prisma = makeClient(kind, file);

  // 1. parent → child id chain inside one transaction (GRN shape)
  try {
    const ids = await prisma.$transaction(async (tx) => {
      const grn = await tx.grn.create({
        data: { grnNo: `AT-${kind}-1`, supplierId: 1, date: new Date("2026-01-05"), totalPaisa: 100, createdBy: "t" },
      });
      const item = await tx.grnItem.create({
        data: { grnId: grn.id, materialId: 1, qtyMicro: 1000, unit: "BAGS", ratePaisa: 500, landedUnitPaisa: 500, amountPaisa: 100 },
      });
      const alloc = await tx.grnAllocation.create({
        data: { grnId: grn.id, grnItemId: item.id, materialId: 1, unit: "BAGS", qtyInMicro: 1000, qtyRemainingMicro: 1000, unitCostPaisa: 500, sourceType: "GRN", costKnown: true, createdAt: new Date("2026-01-05") },
      });
      return { grnId: grn.id, itemId: item.id, allocId: alloc.id };
    });
    check(`${kind}: parent/child ids allocated`, [ids.grnId, ids.itemId, ids.allocId].every((id) => Number.isInteger(id) && id > 0), JSON.stringify(ids));
    const grn = await prisma.grn.findUnique({ where: { id: ids.grnId }, include: { items: true } });
    check(`${kind}: committed with children`, grn?.items?.length === 1 && grn.items[0].id === ids.itemId);
  } catch (error) {
    check(`${kind}: parent/child ids allocated`, false, error.message.slice(0, 300));
  }

  // 2. read-your-writes: see your own create/update/delete in the callback
  try {
    const ok = await prisma.$transaction(async (tx) => {
      const created = await tx.settings.create({ data: { id: 90001, allowNegativeStock: false } });
      const found = await tx.settings.findUnique({ where: { id: created.id } });
      if (!found) throw new Error("created settings row not visible");
      await tx.settings.update({ where: { id: created.id }, data: { allowNegativeStock: true } });
      const updated = await tx.settings.findFirst({ where: { id: created.id } });
      if (!updated?.allowNegativeStock) throw new Error("update not visible to later read");
      await tx.settings.delete({ where: { id: created.id } });
      const gone = await tx.settings.findUnique({ where: { id: created.id } });
      if (gone) throw new Error("delete not visible to later read");
      return true;
    });
    check(`${kind}: read-your-writes (create/update/delete)`, ok === true);
  } catch (error) {
    check(`${kind}: read-your-writes (create/update/delete)`, false, error.message.slice(0, 300));
  }
  check(`${kind}: read-your-writes left no rows`, (await prisma.settings.count({ where: { id: 90001 } })) === 0);

  // 3. FIFO-style overlay: second read must see first line's decrements
  try {
    const seed = async (remaining) =>
      prisma.grnAllocation.create({
        data: { grnId: 0, grnItemId: 0, materialId: 77, unit: "BAGS", qtyInMicro: remaining, qtyRemainingMicro: remaining, unitCostPaisa: 100, sourceType: "GRN", costKnown: true, createdAt: new Date("2026-01-01") },
      });
    const layerA = await seed(1000);
    const layerB = await seed(500);
    const result = await prisma.$transaction(async (tx) => {
      const lines = [1200, 300];
      const seen = [];
      for (const need of lines) {
        const layers = await tx.grnAllocation.findMany({
          where: { materialId: 77, qtyRemainingMicro: { gt: 0 } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });
        seen.push(layers.map((l) => [l.id, l.qtyRemainingMicro]));
        let left = need;
        for (const layer of layers) {
          if (left <= 0) break;
          const take = Math.min(left, layer.qtyRemainingMicro);
          await tx.grnAllocation.update({ where: { id: layer.id }, data: { qtyRemainingMicro: { decrement: take } } });
          left -= take;
        }
        if (left > 0) throw new Error(`short by ${left}`);
      }
      return seen;
    });
    const [line1, line2] = result;
    check(`${kind}: line1 saw both layers`, line1.length === 2 && line1[0][1] === 1000, JSON.stringify(line1));
    check(`${kind}: line2 saw layerA exhausted (refiltered)`, line2.length === 1 && line2[0][0] === layerB.id && line2[0][1] === 300, JSON.stringify(line2));
    const a = await prisma.grnAllocation.findUnique({ where: { id: layerA.id } });
    const b = await prisma.grnAllocation.findUnique({ where: { id: layerB.id } });
    check(`${kind}: decrements committed`, a.qtyRemainingMicro === 0 && b.qtyRemainingMicro === 0, `a=${a.qtyRemainingMicro} b=${b.qtyRemainingMicro}`);
    await prisma.grnAllocation.deleteMany({ where: { materialId: 77 } });
  } catch (error) {
    check(`${kind}: FIFO overlay`, false, error.message.slice(0, 300));
  }

  // 4. upsert twice in one tx sees its own increment (nextDocNo shape)
  try {
    const nos = await prisma.$transaction(async (tx) => {
      const first = await tx.billCounter.upsert({
        where: { namespace: `AT-${kind}` },
        create: { namespace: `AT-${kind}`, lastNo: 1 },
        update: { lastNo: { increment: 1 } },
      });
      const second = await tx.billCounter.upsert({
        where: { namespace: `AT-${kind}` },
        create: { namespace: `AT-${kind}`, lastNo: 1 },
        update: { lastNo: { increment: 1 } },
      });
      return [first.lastNo, second.lastNo];
    });
    check(`${kind}: upsert increments visible in-tx`, nos[0] === 1 && nos[1] === 2, JSON.stringify(nos));
  } catch (error) {
    check(`${kind}: upsert increments visible in-tx`, false, error.message.slice(0, 300));
  }

  // 5. groupBy/aggregate see in-tx creates (postMoney → synchronize shape)
  try {
    const sums = await prisma.$transaction(async (tx) => {
      const account = await tx.account.create({ data: { name: `AT ${kind}`, kind: "CASH", role: "OPERATING", isActive: true } });
      await tx.accountTransaction.create({ data: { accountId: account.id, date: new Date("2026-01-02"), amountPaisa: 700, direction: "IN", method: "CASH", partyType: "", sourceType: "AT", createdBy: "t" } });
      await tx.accountTransaction.create({ data: { accountId: account.id, date: new Date("2026-01-02"), amountPaisa: 200, direction: "OUT", method: "CASH", partyType: "", sourceType: "AT", createdBy: "t" } });
      const groups = await tx.accountTransaction.groupBy({
        by: ["direction"],
        where: { accountId: account.id, isVoid: false },
        _sum: { amountPaisa: true },
      });
      const agg = await tx.accountTransaction.aggregate({
        where: { accountId: account.id, isVoid: false },
        _sum: { amountPaisa: true },
      });
      return { groups, agg, accountId: account.id };
    });
    const inSum = sums.groups.find((g) => g.direction === "IN")?._sum.amountPaisa;
    const outSum = sums.groups.find((g) => g.direction === "OUT")?._sum.amountPaisa;
    check(`${kind}: groupBy sees in-tx creates`, inSum === 700 && outSum === 200, JSON.stringify(sums.groups));
    check(`${kind}: aggregate sees in-tx creates`, sums.agg._sum.amountPaisa === 900, JSON.stringify(sums.agg));
    // balance helper shape: account created in the same tx is readable with defaults
    const balance = await prisma.$transaction(async (tx) => {
      const account = await tx.account.findUnique({ where: { id: sums.accountId } });
      const agg2 = await tx.accountTransaction.groupBy({ by: ["direction"], where: { accountId: account.id, isVoid: false }, _sum: { amountPaisa: true } });
      const opened = account.openingBalancePaisa;
      const inS = agg2.find((g) => g.direction === "IN")?._sum.amountPaisa ?? 0;
      const outS = agg2.find((g) => g.direction === "OUT")?._sum.amountPaisa ?? 0;
      return opened + inS - outS;
    });
    check(`${kind}: in-tx account balance math`, balance === 500, `balance=${balance}`);
    await prisma.accountTransaction.deleteMany({ where: { sourceType: "AT" } });
    await prisma.account.deleteMany({ where: { name: `AT ${kind}` } });
  } catch (error) {
    check(`${kind}: groupBy/aggregate with in-tx creates`, false, error.message.slice(0, 300));
  }

  // 6. missing-row update/delete reject like Prisma's P2025
  try {
    await prisma.$transaction(async (tx) => {
      await tx.account.update({ where: { id: 999999999 }, data: { name: "nope" } });
    });
    check(`${kind}: update of missing row throws`, false, "no error");
  } catch (error) {
    check(`${kind}: update of missing row throws`, /required but not found/.test(error.message), error.message.slice(0, 160));
  }
  try {
    await prisma.$transaction(async (tx) => {
      await tx.account.delete({ where: { id: 999999999 } });
    });
    check(`${kind}: delete of missing row throws`, false, "no error");
  } catch (error) {
    check(`${kind}: delete of missing row throws`, /required but not found/.test(error.message), error.message.slice(0, 160));
  }

  // 7. rollback: a throw after writes commits nothing
  const beforeCount = await prisma.auditLog.count();
  try {
    await prisma.$transaction(async (tx) => {
      await tx.auditLog.create({ data: { username: "t", module: "at", action: "X", entityType: "T", entityId: 1, detail: "{}" } });
      await tx.auditLog.create({ data: { username: "t", module: "at", action: "Y", entityType: "T", entityId: 2, detail: "{}" } });
      throw new Error("boom");
    });
    check(`${kind}: rollback discards writes`, false, "no error");
  } catch (error) {
    check(`${kind}: rollback discards writes`, error.message === "boom", error.message.slice(0, 160));
  }
  check(`${kind}: rollback left no rows`, (await prisma.auditLog.count()) === beforeCount);

  // 8. atomicity: a statement failing inside the batch commits nothing
  await prisma.auditLog.create({ data: { id: 1, username: "seed", module: "at", action: "SEED", entityType: "T", entityId: 0, detail: "{}" } }).catch(async () => {
    // id may already exist from a previous run — ensure exactly one row with id 1
  });
  const seededCount = await prisma.auditLog.count({ where: { id: 1 } });
  try {
    await prisma.$transaction(async (tx) => {
      await tx.auditLog.create({ data: { username: "t", module: "at", action: "KEEP", entityType: "T", entityId: 1, detail: "{}" } });
      await tx.auditLog.create({ data: { id: 1, username: "t", module: "at", action: "DUP", entityType: "T", entityId: 2, detail: "{}" } });
    });
    check(`${kind}: failing batch aborts atomically`, false, "no error");
  } catch (error) {
    check(`${kind}: failing batch aborts atomically`, true, error.message.slice(0, 120));
  }
  check(`${kind}: failing batch left no rows`, (await prisma.auditLog.count()) === beforeCount + seededCount, `before=${beforeCount} seeded=${seededCount} now=${await prisma.auditLog.count()}`);

  // 9. update/delete return values carry real fields
  try {
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.cashFlowEntry.create({
        data: { date: new Date("2026-01-03"), amountPaisa: 100 },
      });
      const updated = await tx.cashFlowEntry.update({ where: { id: created.id }, data: { amountPaisa: 250 } });
      const deleted = await tx.cashFlowEntry.delete({ where: { id: created.id } });
      return { updated, deleted };
    });
    check(`${kind}: update returns merged row`, row.updated.amountPaisa === 250 && Number.isInteger(row.updated.id), JSON.stringify(row.updated).slice(0, 160));
    check(`${kind}: delete returns the row`, row.deleted.amountPaisa === 250 && Number.isInteger(row.deleted.id));
  } catch (error) {
    check(`${kind}: update/delete return values`, false, error.message.slice(0, 300));
  }

  // 10. counts for updateMany/deleteMany
  try {
    const counts = await prisma.$transaction(async (tx) => {
      const mk = (n) => tx.auditLog.create({ data: { username: "bulk", module: "at", action: "B", entityType: "T", entityId: n, detail: "{}" } });
      await mk(1); await mk(2); await mk(3);
      const updated = await tx.auditLog.updateMany({ where: { username: "bulk" }, data: { module: "bulk2" } });
      const deleted = await tx.auditLog.deleteMany({ where: { username: "bulk" } });
      const remaining = await tx.auditLog.count({ where: { username: "bulk" } });
      return { updated: updated.count, deleted: deleted.count, remaining };
    });
    check(`${kind}: updateMany/deleteMany counts`, counts.updated === 3 && counts.deleted === 3 && counts.remaining === 0, JSON.stringify(counts));
  } catch (error) {
    check(`${kind}: updateMany/deleteMany counts`, false, error.message.slice(0, 300));
  }
}

// ---------- run both backends ----------
const libsqlFile = path.resolve("prisma/atomic-libsql.db");
const d1File = path.resolve("prisma/atomic-d1.db");
await freshDb(libsqlFile);
await freshDb(d1File);
await suite("libsql", libsqlFile);
await suite("d1", d1File);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
