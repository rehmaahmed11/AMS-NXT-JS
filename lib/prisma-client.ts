import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";

/** Local SQLite uses the same driver-adapter path as D1 (no native engine download). */
export function createLocalClient() {
  const url = process.env.DATABASE_URL || "file:prisma/ams.db";
  if (!url.startsWith("file:")) throw new Error("Local DATABASE_URL must be a file: SQLite URL.");
  const file = url.slice("file:".length);
  const adapter = new PrismaLibSQL({ url: `file:${file}` });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}
