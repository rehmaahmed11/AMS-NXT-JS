/**
 * Synthetic interactive transactions over the batch-atomic adapter
 * (./batch-adapter.ts).
 *
 * The callback receives a client that behaves like Prisma's interactive
 * transaction client, but with semantics a single D1 batch can actually
 * honour:
 *
 *  - Writes are buffered by the adapter and committed as one atomic batch.
 *  - Reads execute eagerly against committed state, then the buffered writes
 *    are overlaid in memory so read-your-writes works inside the callback.
 *  - `create` allocates primary keys up-front (MAX(id)+1 per model per tx)
 *    so child rows can reference parents before the batch runs; a key race
 *    makes the whole batch fail atomically and the caller can retry.
 *
 * Everything the app actually calls is supported; anything exotic throws
 * loudly instead of silently losing atomicity or read-your-writes.
 */
import type { Prisma } from "@prisma/client";

type AnyRecord = Record<string, unknown>;
type Delegate = Record<string, (...args: any[]) => Promise<any>>;

type Op =
  | { model: string; type: "create"; row: AnyRecord }
  | { model: string; type: "update" | "updateMany"; where: unknown; data: AnyRecord }
  | { model: string; type: "delete" | "deleteMany"; where: unknown };

const RELATION_WRITE_KEYS = ["create", "connect", "connectOrCreate", "update", "upsert", "delete", "disconnect"];
const RELATION_FILTER_KEYS = ["some", "none", "every", "is", "isNot"];

/**
 * Scalar defaults Prisma omits from INSERTs that in-transaction reads lean
 * on. Values mirror the schema (`isVoid @default(false)`, account opening
 * balances, `createdAt @default(now())`); `data` always wins.
 */
const CREATE_DEFAULTS: AnyRecord = {
  isVoid: false,
  voidedAt: null,
  createdAt: new Date(),
  openingBalancePaisa: 0,
  openingBalanceDate: null,
};

function isPlainObject(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !(value instanceof Date) && !Array.isArray(value);
}

function assertFlatWrite(data: AnyRecord, where: string) {
  for (const [key, value] of Object.entries(data)) {
    if (isPlainObject(value) && RELATION_WRITE_KEYS.some((op) => op in value)) {
      throw new Error(`Nested relation write on '${key}' (${where}) is not supported inside atomic transactions.`);
    }
  }
}

function comparable(value: unknown): unknown {
  if (value instanceof Date) return value.getTime();
  return value;
}

function matchValue(rowValue: unknown, expected: unknown): boolean {
  if (expected instanceof Date || rowValue instanceof Date) {
    const time = (value: unknown) => (value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN);
    return time(rowValue) === time(expected);
  }
  if (rowValue === undefined && expected !== undefined) {
    // Overlay rows may omit schema defaults; SQLite scalar defaults are the
    // JS zero values, so a missing field matches a zero-ish expectation.
    return expected === null || expected === false || expected === 0 || expected === "";
  }
  return rowValue === expected;
}

function matchOps(rowValue: unknown, ops: AnyRecord): boolean {
  for (const [op, operand] of Object.entries(ops)) {
    switch (op) {
      case "equals":
        if (!matchValue(rowValue, operand)) return false;
        break;
      case "in":
        if (!Array.isArray(operand) || !operand.some((candidate) => matchValue(rowValue, candidate))) return false;
        break;
      case "not":
        if (isPlainObject(operand)) {
          if (matchOps(rowValue, operand)) return false;
        } else if (matchValue(rowValue, operand)) return false;
        break;
      case "lt":
      case "lte":
      case "gt":
      case "gte": {
        if (rowValue === undefined || rowValue === null) return false;
        const left = comparable(rowValue) as number;
        const right = comparable(operand) as number;
        if (typeof left !== "number" && typeof left !== "string") return false;
        if (op === "lt" && !(left < right)) return false;
        if (op === "lte" && !(left <= right)) return false;
        if (op === "gt" && !(left > right)) return false;
        if (op === "gte" && !(left >= right)) return false;
        break;
      }
      case "contains":
      case "startsWith":
      case "endsWith": {
        if (typeof rowValue !== "string" || typeof operand !== "string") return false;
        if (op === "contains" && !rowValue.includes(operand)) return false;
        if (op === "startsWith" && !rowValue.startsWith(operand)) return false;
        if (op === "endsWith" && !rowValue.endsWith(operand)) return false;
        break;
      }
      default:
        throw new Error(`Unsupported query operator '${op}' inside atomic transactions.`);
    }
  }
  return true;
}

function evalWhere(row: AnyRecord, where: unknown): boolean {
  if (where === undefined || where === null) return true;
  if (!isPlainObject(where)) throw new Error("Unsupported where clause inside atomic transactions.");
  return Object.entries(where).every(([key, condition]) => {
    if (key === "AND") return (Array.isArray(condition) ? condition : [condition]).every((part) => evalWhere(row, part));
    if (key === "OR") return (Array.isArray(condition) ? condition : [condition]).some((part) => evalWhere(row, part));
    if (key === "NOT") {
      return Array.isArray(condition)
        ? !condition.some((part) => evalWhere(row, part))
        : !evalWhere(row, condition);
    }
    if (condition === undefined) return true;
    if (isPlainObject(condition)) {
      const keys = Object.keys(condition);
      if (keys.some((k) => RELATION_FILTER_KEYS.includes(k))) {
        throw new Error(`Relation filter on '${key}' is not supported inside atomic transactions.`);
      }
      if (keys.some((k) => ["in", "not", "lt", "lte", "gt", "gte", "equals", "contains", "startsWith", "endsWith"].includes(k))) {
        return matchOps(row[key], condition);
      }
      // Compound unique key: { uq_name: { fieldA: 1, fieldB: 2 } }
      return Object.entries(condition).every(([subKey, subValue]) => matchValue(row[subKey], subValue));
    }
    return matchValue(row[key], condition);
  });
}

function applyData(row: AnyRecord, data: AnyRecord): AnyRecord {
  const out = { ...row };
  for (const [key, value] of Object.entries(data)) {
    if (value === null) {
      out[key] = null;
      continue;
    }
    if (isPlainObject(value)) {
      if ("set" in value) {
        out[key] = value.set;
        continue;
      }
      if ("increment" in value || "decrement" in value) {
        const delta = ("increment" in value ? value.increment : value.decrement) as number;
        const current = typeof out[key] === "number" ? (out[key] as number) : 0;
        out[key] = "increment" in value ? current + delta : current - delta;
        continue;
      }
      throw new Error(`Unsupported nested update on '${key}' inside atomic transactions.`);
    }
    out[key] = value;
  }
  return out;
}

function sortRows(rows: AnyRecord[], orderBy: unknown): AnyRecord[] {
  if (!orderBy) return rows;
  const terms = Array.isArray(orderBy) ? orderBy : [orderBy];
  const parsed = terms.map((term) => {
    if (typeof term === "string") return { field: term, dir: "asc" as const };
    if (isPlainObject(term)) {
      const entries = Object.entries(term);
      if (entries.length !== 1) throw new Error("Unsupported orderBy inside atomic transactions.");
      const [field, dir] = entries[0];
      if (dir !== "asc" && dir !== "desc") throw new Error(`Unsupported orderBy direction '${String(dir)}' inside atomic transactions.`);
      return { field, dir };
    }
    throw new Error("Unsupported orderBy inside atomic transactions.");
  });
  return [...rows].sort((a, b) => {
    for (const { field, dir } of parsed) {
      const left = comparable(a[field]);
      const right = comparable(b[field]);
      if (left === right) continue;
      if (left === undefined || left === null) return dir === "asc" ? 1 : -1;
      if (right === undefined || right === null) return dir === "asc" ? -1 : 1;
      const result = left < right ? -1 : 1;
      return dir === "asc" ? result : -result;
    }
    return 0;
  });
}

function projectRows(rows: AnyRecord[], select: AnyRecord): AnyRecord[] {
  for (const [key, value] of Object.entries(select)) {
    if (isPlainObject(value)) throw new Error(`Relation/complex select on '${key}' is not supported inside atomic transactions.`);
  }
  return rows.map((row) => {
    const out: AnyRecord = {};
    for (const [key, keep] of Object.entries(select)) if (keep) out[key] = row[key];
    return out;
  });
}

function aggregateValues(rows: AnyRecord[], spec: AnyRecord, kind: "_sum" | "_avg" | "_min" | "_max" | "_count"): AnyRecord {
  const out: AnyRecord = {};
  for (const [field, requested] of Object.entries(spec)) {
    if (!requested) continue;
    if (kind === "_count") {
      out[field] = field === "*"
        ? rows.length
        : rows.filter((row) => row[field] !== null && row[field] !== undefined).length;
      continue;
    }
    const values = rows
      .map((row) => row[field])
      .filter((value): value is number | Date => typeof value === "number" || value instanceof Date)
      .map((value) => (value instanceof Date ? value.getTime() : value));
    if (kind === "_sum") out[field] = values.length ? values.reduce((sum, value) => sum + value, 0) : null;
    else if (kind === "_avg") out[field] = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    else if (kind === "_min") out[field] = values.length ? Math.min(...values) : null;
    else out[field] = values.length ? Math.max(...values) : null;
  }
  return out;
}

function runAggregate(rows: AnyRecord[], args: AnyRecord): AnyRecord {
  const result: AnyRecord = {};
  for (const kind of ["_sum", "_avg", "_min", "_max", "_count"] as const) {
    if (isPlainObject(args[kind])) result[kind] = aggregateValues(rows, args[kind] as AnyRecord, kind);
  }
  return result;
}

function runGroupBy(rows: AnyRecord[], args: AnyRecord): AnyRecord[] {
  if (args.having) throw new Error("groupBy having is not supported inside atomic transactions.");
  const by: string[] = Array.isArray(args.by) ? args.by : [args.by];
  const groups = new Map<string, { key: AnyRecord; rows: AnyRecord[] }>();
  for (const row of rows) {
    const keyValues = by.map((field) => (row[field] instanceof Date ? (row[field] as Date).toISOString() : row[field]));
    const groupKey = JSON.stringify(keyValues);
    let group = groups.get(groupKey);
    if (!group) {
      group = { key: Object.fromEntries(by.map((field, i) => [field, row[field]])), rows: [] };
      groups.set(groupKey, group);
    }
    group.rows.push(row);
  }
  return [...groups.values()].map((group) => {
    const out: AnyRecord = { ...group.key };
    for (const kind of ["_sum", "_avg", "_min", "_max", "_count"] as const) {
      if (isPlainObject(args[kind])) out[kind] = aggregateValues(group.rows, args[kind] as AnyRecord, kind);
    }
    return out;
  });
}

function notFound(model: string): Error {
  return new Error(
    `An operation failed because it depends on one or more records that were required but not found. No record was found for a ${model} update or delete.`,
  );
}

class Journal {
  readonly ops: Op[] = [];
  private readonly maxIds = new Map<string, number>();

  async nextId(model: string, delegate: Delegate): Promise<number> {
    let max = this.maxIds.get(model);
    if (max === undefined) {
      // Read the pre-transaction high-water mark eagerly (real DB state);
      // ids handed out during this transaction are tracked in maxIds.
      const result = (await delegate.aggregate({ _max: { id: true } })) as { _max?: { id?: number | null } };
      max = Number(result?._max?.id ?? 0);
      this.maxIds.set(model, max);
    }
    const next = max + 1;
    this.maxIds.set(model, next);
    return next;
  }

  overlay(model: string, rows: AnyRecord[], queryWhere: unknown): AnyRecord[] {
    let out = rows;
    for (const op of this.ops) {
      if (op.model !== model) continue;
      if (op.type === "create") {
        out = [...out, op.row];
      } else if (op.type === "update" || op.type === "updateMany") {
        out = out.map((row) => (evalWhere(row, op.where) ? applyData(row, op.data as AnyRecord) : row));
      } else {
        out = out.filter((row) => !evalWhere(row, op.where));
      }
    }
    if (queryWhere !== undefined && queryWhere !== null) out = out.filter((row) => evalWhere(row, queryWhere));
    return out;
  }
}

async function readRows(
  model: string,
  delegate: Delegate,
  journal: Journal,
  args: {
    where?: unknown;
    orderBy?: unknown;
    select?: AnyRecord;
    include?: unknown;
    distinct?: string[];
    skip?: number;
    take?: number;
  },
  unique: boolean,
): Promise<AnyRecord[]> {
  if (args.include) {
    throw new Error(
      `Relation include on '${model}' is not supported inside atomic transactions; fetch the related rows with explicit queries.`,
    );
  }
  const dbRows: AnyRecord[] = unique
    ? [await delegate.findUnique({ where: args.where })]
    : await delegate.findMany({ where: args.where, orderBy: args.orderBy });
  let rows = dbRows.filter((row): row is AnyRecord => row !== null && row !== undefined).map((row) => ({ ...row }));
  rows = journal.overlay(model, rows, args.where);
  rows = args.orderBy ? sortRows(rows, args.orderBy) : rows;
  if (args.distinct?.length) {
    const seen = new Set<string>();
    rows = rows.filter((row) => {
      const key = JSON.stringify(args.distinct!.map((field) => (row[field] instanceof Date ? (row[field] as Date).toISOString() : row[field])));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  if (args.skip) rows = rows.slice(args.skip);
  if (args.take !== undefined) rows = rows.slice(0, args.take);
  if (args.select) rows = projectRows(rows, args.select);
  return rows;
}

function makeModel(model: string, reads: Delegate, writes: Delegate, journal: Journal) {
  // Reads run on the plain client (committed state + journal overlay); writes
  // are compiled by the itx client and buffered for the atomic batch. Keeping
  // reads off the itx means the buffering adapter never sees SELECTs.
  const read = (args: AnyRecord = {}, unique = false) => readRows(model, reads, journal, args, unique);

  return {
    async create(args: AnyRecord = {}) {
      const data = (args.data ?? {}) as AnyRecord;
      assertFlatWrite(data, `${model}.create`);
      const row: AnyRecord = { ...CREATE_DEFAULTS, ...data };
      if (row.id === undefined || row.id === null) row.id = await journal.nextId(model, reads);
      journal.ops.push({ model, type: "create", row });
      await writes.create({ ...args, data: { ...data, id: row.id } });
      return { ...row };
    },

    async createMany() {
      throw new Error(`${model}.createMany is not supported inside atomic transactions; use repeated create calls.`);
    },

    async update(args: AnyRecord) {
      const where = args.where;
      const [existing] = await read({ where }, true);
      if (!existing) throw notFound(model);
      const data = (args.data ?? {}) as AnyRecord;
      assertFlatWrite(data, `${model}.update`);
      journal.ops.push({ model, type: "update", where, data });
      await writes.update(args);
      return applyData(existing, data);
    },

    async updateMany(args: AnyRecord) {
      const matched = await read({ where: args.where });
      const data = (args.data ?? {}) as AnyRecord;
      assertFlatWrite(data, `${model}.updateMany`);
      journal.ops.push({ model, type: "updateMany", where: args.where, data });
      await writes.updateMany(args);
      return { count: matched.length };
    },

    async upsert(args: AnyRecord) {
      const where = args.where;
      const [existing] = await read({ where }, true);
      if (existing) {
        const data = (args.update ?? {}) as AnyRecord;
        assertFlatWrite(data, `${model}.upsert.update`);
        journal.ops.push({ model, type: "update", where, data });
        // Branch ourselves from the overlay-aware read; the stock upsert would
        // re-decide from committed state only.
        await writes.update({ where, data });
        return applyData(existing, data);
      }
      const data = (args.create ?? {}) as AnyRecord;
      assertFlatWrite(data, `${model}.upsert.create`);
      const row: AnyRecord = { ...CREATE_DEFAULTS, ...data };
      if (row.id === undefined || row.id === null) row.id = await journal.nextId(model, reads);
      journal.ops.push({ model, type: "create", row });
      await writes.create({ data: { ...data, id: row.id } });
      return { ...row };
    },

    async delete(args: AnyRecord) {
      const [existing] = await read({ where: args.where }, true);
      if (!existing) throw notFound(model);
      journal.ops.push({ model, type: "delete", where: args.where });
      await writes.delete(args);
      return existing;
    },

    async deleteMany(args: AnyRecord = {}) {
      const matched = await read({ where: args.where });
      journal.ops.push({ model, type: "deleteMany", where: args.where });
      await writes.deleteMany(args);
      return { count: matched.length };
    },

    async findMany(args: AnyRecord = {}) {
      return read(args);
    },

    async findFirst(args: AnyRecord = {}) {
      const [row] = await read(args);
      return row ?? null;
    },

    async findFirstOrThrow(args: AnyRecord = {}) {
      const [row] = await read(args);
      if (!row) throw notFound(model);
      return row;
    },

    async findUnique(args: AnyRecord) {
      const [row] = await read(args, true);
      return row ?? null;
    },

    async findUniqueOrThrow(args: AnyRecord) {
      const [row] = await read(args, true);
      if (!row) throw notFound(model);
      return row;
    },

    async count(args: AnyRecord = {}) {
      return (await read({ where: args.where })).length;
    },

    async aggregate(args: AnyRecord) {
      const rows = await read({ where: args.where });
      return runAggregate(rows, args);
    },

    async groupBy(args: AnyRecord) {
      const rows = await read({ where: args.where });
      return runGroupBy(rows, args);
    },
  };
}

function isModelDelegate(value: unknown): value is Delegate {
  return isPlainObject(value) && typeof value.findMany === "function";
}

/** Wrap a PrismaClient so every $transaction runs as a synthetic atomic tx. */
export function wrapAtomicClient<T extends object>(client: T): T {
  return new Proxy(client, {
    get(target, property, receiver) {
      if (property === "$transaction") {
        return (arg: unknown, options?: unknown) => {
          if (Array.isArray(arg)) {
            throw new Error(
              "Array-form $transaction is not supported with the atomic adapter; use the callback form prisma.$transaction(async (tx) => ...).",
            );
          }
          if (typeof arg !== "function") throw new Error("$transaction expects a callback.");
          return runAtomicTransaction(
            target as unknown as Delegate,
            arg as (tx: unknown) => Promise<unknown>,
            options as { maxWait?: number; timeout?: number } | undefined,
          );
        };
      }
      const value = Reflect.get(target, property, receiver);
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  }) as T;
}

export async function runAtomicTransaction<T>(
  client: Delegate,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { maxWait?: number; timeout?: number },
): Promise<T> {
  return client.$transaction(
    async (itx: Delegate) => {
      const journal = new Journal();
      const synthetic = new Proxy({} as Delegate, {
        get(_target, property) {
          if (typeof property !== "string") return undefined;
          if (property.startsWith("$")) {
            const value = itx[property];
            return typeof value === "function" ? value.bind(itx) : value;
          }
          const reads = client[property];
          const writes = itx[property];
          if (isModelDelegate(reads) && isModelDelegate(writes)) {
            return makeModel(property, reads, writes, journal);
          }
          const value = writes ?? reads;
          return typeof value === "function" ? value.bind(itx) : value;
        },
      });
      return await fn(synthetic as unknown as Prisma.TransactionClient);
    },
    { maxWait: 10_000, timeout: 120_000, ...options },
  ) as Promise<T>;
}
