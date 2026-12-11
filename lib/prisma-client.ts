import { PrismaClient } from "@prisma/client";
import { createAtomicAdapterFactory } from "./batch-adapter";
import { wrapAtomicClient } from "./synthetic-tx";

/** Local SQLite uses the same driver-adapter path as D1 (no native engine download). */
export function createLocalClient() {
  const url = process.env.DATABASE_URL || "file:prisma/ams.db";
  if (!url.startsWith("file:")) throw new Error("Local DATABASE_URL must be a file: SQLite URL.");
  const adapter = createAtomicAdapterFactory({ kind: "libsql", url });
  return wrapAtomicClient(
    new PrismaClient({
      adapter: adapter as never,
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    }),
  );
}
