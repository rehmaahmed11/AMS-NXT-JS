// Apply the exact versioned D1 schema to a local SQLite test database.
// Usage: DATABASE_URL=file:./prisma/ams-test.db node scripts/apply-local-schema.mjs
import fs from "node:fs/promises";
import path from "node:path";
import { createClient } from "@libsql/client";

const url = process.env.DATABASE_URL || "file:prisma/ams.db";
if (!url.startsWith("file:")) throw new Error("DATABASE_URL must be a file: URL.");
const file = path.resolve(url.slice("file:".length));
await fs.mkdir(path.dirname(file), { recursive: true });
const client = createClient({ url: `file:${file}` });
try {
  const dir = path.resolve("prisma/d1");
  const migrations = (await fs.readdir(dir)).filter((name) => /^\d+.*\.sql$/.test(name)).sort();
  for (const migration of migrations) {
    const sql = await fs.readFile(path.join(dir, migration), "utf8");
    await client.executeMultiple(sql);
    console.log(`Applied ${migration}`);
  }
  const check = await client.execute("PRAGMA integrity_check");
  console.log(`Integrity: ${check.rows[0]?.integrity_check ?? "unknown"}`);
} finally {
  client.close();
}
