import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { createClient } from "@libsql/client";

export function isCloudflareRuntime() {
  return Boolean((globalThis as unknown as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")]);
}

function databaseFile() {
  const url = process.env.DATABASE_URL || "file:prisma/ams.db";
  if (!url.startsWith("file:")) throw new Error("Backups require a local file: SQLite database.");
  return url.slice("file:".length);
}

function backupDir(configured?: string) {
  return path.resolve(configured || process.env.BACKUP_DIR || "backups");
}

function sqlLiteral(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}

async function sha256(file: string) {
  const hash = createHash("sha256");
  hash.update(await fs.readFile(file));
  return hash.digest("hex");
}

/**
 * Consistent online SQLite snapshot. VACUUM INTO reads a transactional snapshot
 * including committed WAL content; the result is then opened independently and
 * checked before it is reported as a usable backup.
 */
export async function createBackup(label = "manual", configuredDir?: string) {
  if (isCloudflareRuntime()) {
    throw new Error("Local file backups are unavailable on D1. Use a Cloudflare D1 export/backup and verify it outside the Worker.");
  }
  const source = databaseFile();
  await fs.access(source);
  const dir = backupDir(configuredDir);
  await fs.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safe = label.replace(/[^a-z0-9_-]/gi, "-").slice(0, 30) || "manual";
  const fileName = `ams-${stamp}-${safe}-${process.pid}.db`;
  const dest = path.join(dir, fileName);

  const client = createClient({ url: `file:${source}` });
  try {
    await client.execute(`VACUUM INTO ${sqlLiteral(dest)}`);
  } finally {
    client.close();
  }

  try {
    const verify = createClient({ url: `file:${dest}` });
    try {
      const result = await verify.execute("PRAGMA integrity_check");
      const messages = result.rows.map((row) => String(row.integrity_check ?? Object.values(row)[0] ?? ""));
      if (messages.length !== 1 || messages[0] !== "ok") throw new Error(`Backup integrity check failed: ${messages.join(", ")}`);
      const userTable = await verify.execute("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'User'");
      if (Number(userTable.rows[0]?.n ?? 0) !== 1) throw new Error("Backup is missing the application schema.");
    } finally {
      verify.close();
    }
    const stat = await fs.stat(dest);
    const checksum = await sha256(dest);
    return { fileName, sizeBytes: stat.size, path: dest, checksumSha256: checksum, verified: true };
  } catch (error) {
    await fs.rm(dest, { force: true });
    throw error;
  }
}

export async function listBackups(configuredDir?: string) {
  if (isCloudflareRuntime()) return [];
  const dir = backupDir(configuredDir);
  try {
    const files = await fs.readdir(dir);
    const out = [];
    for (const file of files.filter((name) => name.endsWith(".db"))) {
      const fullPath = path.join(dir, file);
      const stat = await fs.stat(fullPath);
      out.push({ fileName: file, sizeBytes: stat.size, modifiedAt: stat.mtime });
    }
    return out.sort((a, b) => b.modifiedAt.getTime() - a.modifiedAt.getTime());
  } catch {
    return [];
  }
}
