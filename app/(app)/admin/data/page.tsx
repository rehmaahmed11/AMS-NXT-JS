import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

export default async function DataLabPage() {
  await pageUser("governance");

  const counts = await Promise.all([
    prisma.client.count(),
    prisma.supplier.count(),
    prisma.material.count(),
    prisma.grn.count(),
    prisma.directSale.count(),
    prisma.booking.count(),
    prisma.materialReturn.count(),
    prisma.stockMovement.count(),
    prisma.accountTransaction.count(),
    prisma.auditLog.count(),
    prisma.activityEvent.count(),
  ]);
  const [clients, suppliers, materials, grns, sales, bookings, returns, moves, txs, logs, activity] = counts;

  const [imports, migrations, drafts, cleanup, recon] = await Promise.all([
    prisma.importUpload.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.migrationRun.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.directSaleDraft.findMany({ orderBy: { updatedAt: "desc" }, take: 10 }),
    prisma.taskerCleanupLog.findMany({ orderBy: { deletedAt: "desc" }, take: 10 }),
    prisma.reconBasket.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
  ]);

  const tiles = [
    ["Clients", clients, "/clients"],
    ["Suppliers", suppliers, "/suppliers"],
    ["Materials", materials, "/materials"],
    ["GRNs", grns, "/grn"],
    ["Sales", sales, "/sales"],
    ["Bookings", bookings, "/bookings"],
    ["Returns", returns, "/returns"],
    ["Stock moves", moves, "/stock/movements"],
    ["Money postings", txs, "/accounts/payments"],
    ["Audit entries", logs, "/admin/governance"],
    ["Activity events", activity, "/admin/governance"],
  ] as const;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Data lab</h1>
          <p className="text-[13px] text-[var(--muted)]">Row counts, imports, drafts and cleanup trails</p>
        </div>
        <Link href="/admin/governance" className="btn-ghost">Audit &amp; backups</Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map(([label, n, href]) => (
          <Link key={label} href={href} className="kpi hover:border-[var(--brand)]">
            <div className="kpi-label">{label}</div>
            <div className="kpi-value">{n}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Saved sale drafts</h2></div>
          <table className="table">
            <thead><tr><th>Key</th><th>By</th><th>Updated</th></tr></thead>
            <tbody>
              {drafts.map((d) => (
                <tr key={d.id}><td className="font-mono text-[12px]">{d.key}</td><td className="text-[12px]">{d.createdBy}</td><td className="text-[12px] text-[var(--muted)]">{dateLabel(d.updatedAt)}</td></tr>
              ))}
              {drafts.length === 0 ? <tr><td colSpan={3}><div className="empty">No drafts</div></td></tr> : null}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Tasker cleanup log</h2></div>
          <table className="table">
            <thead><tr><th>Task no.</th><th>Deleted by</th><th>When</th></tr></thead>
            <tbody>
              {cleanup.map((c) => (
                <tr key={c.id}><td className="font-mono text-[12px]">{c.taskNo}</td><td className="text-[12px]">{c.deletedBy}</td><td className="text-[12px] text-[var(--muted)]">{dateLabel(c.deletedAt)}</td></tr>
              ))}
              {cleanup.length === 0 ? <tr><td colSpan={3}><div className="empty">No deleted tasks</div></td></tr> : null}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Spreadsheet imports</h2></div>
          <table className="table">
            <thead><tr><th>File</th><th>Kind</th><th className="num">Rows</th><th>Status</th></tr></thead>
            <tbody>
              {imports.map((i) => (
                <tr key={i.id}><td className="text-[12px]">{i.fileName}</td><td className="text-[12px]">{i.kind}</td><td className="num">{i.rows}</td><td><span className="badge-gray">{i.status}</span></td></tr>
              ))}
              {imports.length === 0 ? <tr><td colSpan={4}><div className="empty">No imports uploaded</div></td></tr> : null}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Legacy migration runs</h2></div>
          <table className="table">
            <thead><tr><th>Run key</th><th>Template</th><th>Status</th></tr></thead>
            <tbody>
              {migrations.map((m) => (
                <tr key={m.id}><td className="font-mono text-[11px]">{m.runKey}</td><td className="text-[12px]">{m.templateType}</td><td><span className="badge-gray">{m.status}</span></td></tr>
              ))}
              {migrations.length === 0 ? <tr><td colSpan={3}><div className="empty">No migration runs</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card card-pad space-y-2">
        <h2 className="section-title">Exports</h2>
        <p className="text-[12px] text-[var(--muted)]">
          Any list can be exported by opening it and using your browser&apos;s print-to-PDF, or by pulling the
          SQLite file directly from <span className="font-mono">prisma/ams.db</span>. The snapshot button in
          Audit &amp; backups copies the whole database.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/reports/register" className="btn-ghost btn-sm">Unified register</Link>
          <Link href="/reports/pnl" className="btn-ghost btn-sm">P&amp;L</Link>
          <Link href="/stock/movements" className="btn-ghost btn-sm">Stock movements</Link>
          {recon.length ? <span className="text-[11px] text-[var(--muted)]">{recon.length} saved recon baskets</span> : null}
        </div>
      </div>
    </div>
  );
}
