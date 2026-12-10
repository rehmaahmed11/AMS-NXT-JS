import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { listBackups } from "@/lib/backup";
import { dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { takeSnapshot, wipeOperationalData } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

function bytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default async function GovernancePage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; module?: string } }) {
  const me = await pageUser("governance");

  const [logs, activity, backups, backupHistory, sessions, systemLocks] = await Promise.all([
    prisma.auditLog.findMany({
      where: searchParams.module ? { module: searchParams.module } : {},
      orderBy: { timestamp: "desc" },
      take: 80,
    }),
    prisma.activityEvent.findMany({ orderBy: { occurredAt: "desc" }, take: 30 }),
    listBackups(),
    prisma.dailyDbBackupHistory.findMany({ orderBy: { startedAt: "desc" }, take: 15 }),
    prisma.session.findMany({ orderBy: { lastSeenAt: "desc" }, take: 15 }),
    prisma.systemLock.findMany(),
  ]);
  const users = await prisma.user.findMany({ select: { id: true, username: true, fullName: true } });
  const userOf = new Map(users.map((u) => [u.id, u]));
  const modules = await prisma.auditLog.groupBy({ by: ["module"], _count: true });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Audit &amp; backups</h1>
          <p className="text-[13px] text-[var(--muted)]">Who did what, and a real copy of the database on disk</p>
        </div>
        <Link href="/admin/data" className="btn-ghost">Data lab</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-4 lg:grid-cols-3">
        <form action={takeSnapshot} className="card card-pad space-y-3">
      <CsrfInput />
          <h2 className="section-title">Take a snapshot</h2>
          <p className="text-[12px] text-[var(--muted)]">
            Copies the SQLite file to <span className="font-mono">backups/</span> with its write-ahead log.
            Restoring is a plain file copy — no special tool needed.
          </p>
          <Field label="Label"><input name="label" className="input" placeholder="month-end, before-import…" /></Field>
          <SubmitButton>Snapshot now</SubmitButton>
        </form>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Snapshots on disk</h2></div>
          <div className="divide-y divide-[var(--surface-sunken)] max-h-64 overflow-y-auto">
            {backups.map((b) => (
              <div key={b.fileName} className="flex items-center justify-between px-4 py-1.5">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[11px]">{b.fileName}</div>
                  <div className="text-[10px] text-[var(--muted)]">{dateLabel(b.modifiedAt)}</div>
                </div>
                <span className="shrink-0 text-[11px] text-[var(--muted)]">{bytes(b.sizeBytes)}</span>
              </div>
            ))}
            {backups.length === 0 ? <div className="empty">No snapshots yet</div> : null}
          </div>
        </div>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Backup runs</h2></div>
          <div className="divide-y divide-[var(--surface-sunken)] max-h-64 overflow-y-auto">
            {backupHistory.map((b) => (
              <div key={b.id} className="px-4 py-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px]">{b.fileName || b.triggerType}</span>
                  <span className={b.status === "OK" ? "badge-green" : "badge-red"}>{b.status}</span>
                </div>
                <div className="text-[10px] text-[var(--muted)]">{dateLabel(b.finishedAt ?? b.startedAt)}</div>
              </div>
            ))}
            {backupHistory.length === 0 ? <div className="empty">No backup runs</div> : null}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        <Link href="/admin/governance" className={!searchParams.module ? "btn-dark btn-sm" : "btn-ghost btn-sm"}>All modules</Link>
        {modules.map((m) => (
          <Link key={m.module} href={`/admin/governance?module=${m.module}`} className={searchParams.module === m.module ? "btn-dark btn-sm" : "btn-ghost btn-sm"}>
            {m.module || "general"} <span className="opacity-60">{m._count}</span>
          </Link>
        ))}
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Audit trail</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>When</th><th>User</th><th>Module</th><th>Action</th><th className="hidden sm:table-cell">Entity</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap text-[11px] text-[var(--muted)]">{l.timestamp.toLocaleString("en-GB")}</td>
                  <td className="text-[12px] font-medium">{l.username || "system"}</td>
                  <td><span className="badge-gray">{l.module || "—"}</span></td>
                  <td className="text-[12px] font-semibold">{l.action}</td>
                  <td className="hidden sm:table-cell font-mono text-[11px] text-[var(--muted)]">
                    {l.entityType}{l.entityId ? ` #${l.entityId}` : ""}
                  </td>
                </tr>
              ))}
              {logs.length === 0 ? <tr><td colSpan={5}><div className="empty">No audit entries</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Active sessions</h2></div>
          <table className="table">
            <thead><tr><th>User</th><th>Started</th><th>Last seen</th><th>State</th></tr></thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="text-[12px] font-medium">{userOf.get(s.userId)?.username ?? s.userId}</td>
                  <td className="text-[11px] text-[var(--muted)]">{s.createdAt.toLocaleString("en-GB")}</td>
                  <td className="text-[11px] text-[var(--muted)]">{s.lastSeenAt.toLocaleString("en-GB")}</td>
                  <td>{s.endedAt ? <span className="badge-gray">Ended</span> : <span className="badge-green">Live</span>}</td>
                </tr>
              ))}
              {sessions.length === 0 ? <tr><td colSpan={4}><div className="empty">No sessions</div></td></tr> : null}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Activity feed</h2></div>
          <div className="divide-y divide-[var(--surface-sunken)] max-h-64 overflow-y-auto">
            {activity.map((a) => (
              <div key={a.id} className="flex items-center justify-between px-4 py-1.5">
                <div className="text-[12px]"><b>{a.username || "system"}</b> <span className="text-[var(--muted)]">{a.module}.{a.action}</span></div>
                <span className="text-[10px] text-[var(--muted)]">{a.occurredAt.toLocaleTimeString("en-GB")}</span>
              </div>
            ))}
            {activity.length === 0 ? <div className="empty">No activity recorded</div> : null}
          </div>
        </div>
      </div>

      {me.role === "ROOT" ? (
        <form action={wipeOperationalData} className="card card-pad space-y-3 border-[#f1d3d3]">
      <CsrfInput />
          <h2 className="section-title text-[var(--danger)]">Danger zone — wipe operational data</h2>
          <p className="text-[12px] text-[var(--muted)]">
            Deletes sales, GRNs, stock movements, money postings and bookings. Keeps users, masters, settings
            and the audit trail. A snapshot is taken automatically before anything is deleted.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Type WIPE to confirm"><input name="confirm" className="input w-40" placeholder="WIPE" required /></Field>
            <SubmitButton className="btn-danger" confirm="This deletes all operational documents. A snapshot is taken first. Continue?">
              Wipe data
            </SubmitButton>
          </div>
        </form>
      ) : null}

      {systemLocks.length ? (
        <div className="card card-pad">
          <h2 className="section-title mb-2">System locks</h2>
          {systemLocks.map((l) => (
            <div key={l.id} className="text-[12px] text-[var(--muted)]">{l.name}: {l.status} {l.owner ? `· ${l.owner}` : ""}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
