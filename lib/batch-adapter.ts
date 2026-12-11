/**
 * Atomic write transactions for SQLite drivers that have no interactive
 * BEGIN/COMMIT (Cloudflare D1, and the local libsql client when we want
 * identical semantics in every runtime).
 *
 * Prisma still compiles every statement; this adapter buffers the write SQL
 * and commits the whole group with one atomic batch — D1's only transaction
 * primitive. SELECTs run eagerly against the real database so reads inside a
 * transaction observe committed state (the synthetic transaction layer in
 * ./synthetic-tx.ts overlays the buffered writes on top for read-your-writes).
 */
import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaLibSQL } from "@prisma/adapter-libsql";

type ArgType = { scalarType: string };

export type BufferedQuery = { sql: string; args: unknown[]; argTypes: ArgType[] };

type QueryResult = { columnNames: string[]; columnTypes: number[]; rows: unknown[][] };

type InnerAdapter = {
  queryRaw(query: unknown): Promise<QueryResult>;
  executeRaw(query: unknown): Promise<number>;
  executeScript?(script: string): Promise<unknown>;
  getConnectionInfo?(): unknown;
  dispose?(): Promise<unknown>;
};

type AtomicDb = {
  runBatch(stmts: BufferedQuery[]): Promise<void>;
};

/** D1 result columns when the driver asks for names (see @prisma/adapter-d1). */
const INT32 = 0;
const READ_RE = /^\s*(select|pragma|with\s)/i;
const RETURNING_RE = /\breturning\b([\s\S]+)$/i;

/** Argument mapping copied from @prisma/adapter-d1. */
function mapArgD1(arg: unknown, argType: ArgType): unknown {
  if (arg === null) return null;
  if (typeof arg === "bigint" || argType.scalarType === "bigint") {
    const asInt = Number.parseInt(`${arg}`);
    if (!Number.isSafeInteger(asInt)) throw new Error(`Invalid Int64-encoded value received: ${arg}`);
    return asInt;
  }
  if (typeof arg === "string" && argType.scalarType === "int") return Number.parseInt(arg);
  if (typeof arg === "string" && argType.scalarType === "float") return Number.parseFloat(arg);
  if (typeof arg === "string" && argType.scalarType === "decimal") return Number.parseFloat(arg);
  if (arg === true) return 1;
  if (arg === false) return 0;
  if (typeof arg === "string" && argType.scalarType === "datetime") arg = new Date(arg);
  if (arg instanceof Date) return arg.toISOString().replace("Z", "+00:00");
  if (typeof arg === "string" && argType.scalarType === "bytes") return Array.from(Buffer.from(arg, "base64"));
  if (arg instanceof Uint8Array) return Array.from(arg);
  return arg;
}

/** Argument mapping copied from @prisma/adapter-libsql (iso8601 timestamps). */
function mapArgLibsql(arg: unknown, argType: ArgType): unknown {
  if (arg === null) return null;
  if (typeof arg === "string" && argType.scalarType === "bigint") return BigInt(arg);
  if (typeof arg === "string" && argType.scalarType === "decimal") return Number.parseFloat(arg);
  if (typeof arg === "string" && argType.scalarType === "datetime") arg = new Date(arg);
  if (arg instanceof Date) return arg.toISOString().replace("Z", "+00:00");
  if (typeof arg === "string" && argType.scalarType === "bytes") return Buffer.from(arg, "base64");
  if (Array.isArray(arg) && argType.scalarType === "bytes") return new Uint8Array(arg);
  return arg;
}

/**
 * Placeholder row for `INSERT/UPDATE ... RETURNING` while the real statement
 * is still buffered. The synthetic layer never lets these values escape (it
 * computes real return values itself); this only keeps Prisma's runtime from
 * treating an empty result as "record not found".
 */
function fabricateReturning(sql: string): QueryResult {
  const match = RETURNING_RE.exec(sql);
  if (!match) return { columnNames: [], columnTypes: [], rows: [] };
  const columns = match[1]
    .split(",")
    .map((part) => {
      const identifiers = part.trim().match(/[`"[\]\w]+/g) ?? [];
      const last = identifiers[identifiers.length - 1] ?? "";
      return last.replace(/[`"\[\]]/g, "");
    })
    .filter(Boolean);
  return {
    columnNames: columns,
    columnTypes: columns.map(() => INT32),
    rows: [columns.map(() => null)],
  };
}

class BufferingTx {
  readonly id = `atomic-tx-${Math.random().toString(36).slice(2)}`;
  /** Prisma's executor reads this to skip SQL-level BEGIN bookkeeping. */
  readonly options = { usePhantomQuery: true };
  private buffered: BufferedQuery[] = [];
  private readonly inner: InnerAdapter;
  private readonly db: AtomicDb;

  constructor(inner: InnerAdapter, db: AtomicDb) {
    this.inner = inner;
    this.db = db;
  }

  async queryRaw(query: BufferedQuery): Promise<QueryResult> {
    if (READ_RE.test(query.sql)) {
      if (this.buffered.length > 0) {
        // Plan-level reads after buffered writes only appear for nested
        // relation writes (create parent + children with a read-back), which
        // this batch model cannot serve: the children are not committed yet.
        throw new Error(
          "A read followed writes in the same statement group. Nested relation writes are not supported here: create related rows as separate statements inside prisma.$transaction(async (tx) => ...).",
        );
      }
      return this.inner.queryRaw(query);
    }
    this.buffered.push(query);
    return fabricateReturning(query.sql);
  }

  async executeRaw(query: BufferedQuery): Promise<number> {
    this.buffered.push(query);
    // Prisma maps 0 changes to "record not found" for update/delete; the real
    // statement runs (with its real effect) at commit, and callers never see
    // this value — the synthetic layer computes honest counts itself.
    return 1;
  }

  async commit(): Promise<void> {
    const stmts = this.buffered;
    this.buffered = [];
    if (stmts.length) await this.db.runBatch(stmts);
  }

  async rollback(): Promise<void> {
    this.buffered = [];
  }
}

type D1Like = {
  prepare(sql: string): { bind(...args: unknown[]): unknown };
  batch(statements: unknown[]): Promise<unknown>;
};

function d1AtomicDb(d1: D1Like): AtomicDb {
  return {
    async runBatch(stmts) {
      const prepared = stmts.map((stmt) =>
        d1.prepare(stmt.sql).bind(...stmt.args.map((arg, i) => mapArgD1(arg, stmt.argTypes[i]))),
      );
      await d1.batch(prepared);
    },
  };
}

/** One cached libsql connection per file URL, with batches serialized. */
const libsqlBatches = new Map<string, { runBatch(stmts: BufferedQuery[]): Promise<void> }>();

function libsqlAtomicDb(url: string): AtomicDb {
  let entry = libsqlBatches.get(url);
  if (!entry) {
    let chain: Promise<void> = Promise.resolve();
    let clientPromise: Promise<import("@libsql/client").Client> | null = null;
    const getClient = () => {
      clientPromise ??= import("@libsql/client").then(({ createClient }) => createClient({ url }));
      return clientPromise;
    };
    entry = {
      runBatch(stmts) {
        // Serialize batches on this connection so concurrent transactions
        // cannot interleave their write groups. A failed batch must not
        // poison the chain for later transactions.
        chain = chain.catch(() => undefined).then(async () => {
          const client = await getClient();
          const tx = await client.transaction("write");
          try {
            for (const stmt of stmts) {
              await tx.execute({
                sql: stmt.sql,
                args: stmt.args.map((arg, i) => mapArgLibsql(arg, stmt.argTypes[i])) as import("@libsql/client").InValue[],
              });
            }
            await tx.commit();
          } catch (error) {
            await tx.rollback();
            throw error;
          }
        });
        return chain;
      },
    };
    libsqlBatches.set(url, entry);
  }
  return entry;
}

export type AtomicAdapterFactory = {
  provider: "sqlite";
  adapterName: "ams-atomic-sqlite";
  connect(): Promise<{
    provider: "sqlite";
    adapterName: "ams-atomic-sqlite";
    queryRaw(query: unknown): Promise<QueryResult>;
    executeRaw(query: unknown): Promise<number>;
    executeScript(script: string): Promise<unknown>;
    getConnectionInfo(): unknown;
    startTransaction(): Promise<BufferingTx>;
    dispose(): Promise<unknown>;
  }>;
};

/**
 * Wrap a stock Prisma driver adapter so interactive transactions become
 * buffered + committed as one atomic batch. The `adapterName` deliberately
 * differs from the stock ones: Prisma hard-blocks interactive transactions
 * for "@prisma/adapter-d1", and this adapter implements them honestly.
 */
export function createAtomicAdapterFactory(
  source: { kind: "d1"; db: D1Like } | { kind: "libsql"; url: string },
): AtomicAdapterFactory {
  const base = source.kind === "d1" ? new PrismaD1(source.db as never) : new PrismaLibSQL({ url: source.url });
  const atomicDb: AtomicDb = source.kind === "d1" ? d1AtomicDb(source.db) : libsqlAtomicDb(source.url);
  return {
    provider: "sqlite",
    adapterName: "ams-atomic-sqlite",
    async connect() {
      const inner = (await (base as unknown as { connect(): Promise<InnerAdapter> }).connect()) as InnerAdapter;
      return {
        provider: "sqlite" as const,
        adapterName: "ams-atomic-sqlite" as const,
        queryRaw: (query: unknown) => inner.queryRaw(query),
        executeRaw: (query: unknown) => inner.executeRaw(query),
        executeScript: (script: string) => (inner.executeScript ? inner.executeScript(script) : Promise.resolve()),
        // The runtime wraps this result as `connectionInfo` verbatim, so it
        // must be the plain info object (or undefined to take the default) —
        // not a promise and not a {provider, connectionInfo} envelope.
        getConnectionInfo: () => inner.getConnectionInfo?.(),
        startTransaction: async () => new BufferingTx(inner, atomicDb),
        dispose: async () => (inner.dispose ? inner.dispose() : undefined),
      };
    },
  };
}
