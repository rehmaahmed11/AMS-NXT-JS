import fs from "node:fs/promises";
import path from "node:path";

/**
 * Copy the SQLite file to the backups folder. This is a real file snapshot, so
 * restoring is a plain file copy and needs no application help.
 */
export async function createBackup(label = "manual") {
  const dbPath = path.join(process.cwd(), "prisma", "ams.db");
  const dir = path.join(process.cwd(), "backups");
  await fs.mkdir(dir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const safe = label.replace(/[^a-z0-9_-]/gi, "-").slice(0, 30);
  const fileName = `ams-${stamp}-${safe}.db`;
  const dest = path.join(dir, fileName);

  await fs.copyFile(dbPath, dest);
  // also copy the write-ahead log so the snapshot is complete
  for (const suffix of ["-wal", "-shm"]) {
    try {
      await fs.copyFile(dbPath + suffix, dest + suffix);
    } catch {
      /* no wal present — fine */
    }
  }
  const stat = await fs.stat(dest);
  return { fileName, sizeBytes: stat.size, path: dest };
}

export async function listBackups() {
  const dir = path.join(process.cwd(), "backups");
  try {
    const files = await fs.readdir(dir);
    const out = [];
    for (const f of files.filter((x) => x.endsWith(".db"))) {
      const st = await fs.stat(path.join(dir, f));
      out.push({ fileName: f, sizeBytes: st.size, modifiedAt: st.mtime });
    }
    return out.sort((a, b) => b.modifiedAt.getTime() - a.modifiedAt.getTime());
  } catch {
    return [];
  }
}
