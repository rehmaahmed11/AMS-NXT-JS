import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa, money } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function BookingsPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; tab?: string } }) {
  await pageUser("bookings");
  const tab = searchParams.tab || "open";

  const bookings = await prisma.booking.findMany({
    where:
      tab === "open" ? { status: { in: ["OPEN", "PARTIAL"] } }
      : tab === "closed" ? { status: "CLOSED" }
      : tab === "cancelled" ? { status: "CANCELLED" }
      : {},
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: { items: true, allocations: true },
  });
  const clients = await prisma.client.findMany({ select: { id: true, name: true } });
  const cName = new Map(clients.map((c) => [c.id, c.name]));

  const open = bookings.filter((b) => b.status === "OPEN" || b.status === "PARTIAL");
  const advances = open.reduce((a, b) => a + Math.max(0, Math.min(b.totalPaisa - b.deliveredPaisa, b.advancePaisa - b.deliveredPaisa)), 0);
  const undelivered = open.reduce((a, b) => a + Math.max(0, b.totalPaisa - b.deliveredPaisa), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Bookings</h1>
          <p className="text-[13px] text-[var(--muted)]">
            Advances held {money(advances)} · {money(undelivered)} still to deliver
          </p>
        </div>
        <Link href="/bookings/new" className="btn-primary">+ New Booking</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Open bookings</div><div className="kpi-value">{open.length}</div></div>
        <div className="kpi"><div className="kpi-label">Advances held (liability)</div><div className="kpi-value text-[var(--brand)]">{money(advances)}</div><div className="kpi-sub">Not revenue</div></div>
        <div className="kpi"><div className="kpi-label">Undelivered value</div><div className="kpi-value">{money(undelivered)}</div><div className="kpi-sub">Revenue recognised only on delivery</div></div>
      </div>

      <div className="flex gap-1">
        {[["open","Open"],["closed","Completed"],["cancelled","Cancelled"],["all","All"]].map(([k,l]) => (
          <Link key={k} href={`/bookings?tab=${k}`} className={tab===k?"btn-dark btn-sm":"btn-ghost btn-sm"}>{l}</Link>
        ))}
      </div>

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Booking</th><th>Date</th><th>Client</th><th className="num">Total</th><th className="num">Advance</th><th className="num">Delivered</th><th>Progress</th><th>Status</th></tr></thead>
            <tbody>
              {bookings.map((b) => {
                // Progress is value-based: micro quantities from KG, bags and
                // service lines are never added together.
                const itemProgress = b.items.length
                  ? b.items.reduce((sum, item) => sum + (item.qtyMicro ? item.allocatedMicro / item.qtyMicro : 0), 0) / b.items.length
                  : 0;
                const pctDone = b.totalPaisa > 0
                  ? Math.round((b.deliveredPaisa / b.totalPaisa) * 100)
                  : Math.round(itemProgress * 100);
                return (
                  <tr key={b.id}>
                    <td className="font-mono text-[12px]"><Link href={`/bookings/${b.id}`} className="link">{b.bookingNo}</Link></td>
                    <td className="whitespace-nowrap text-[12px]">{dateLabel(b.date)}</td>
                    <td className="max-w-[150px] truncate">{cName.get(b.clientId) ?? "—"}</td>
                    <td className="num font-semibold">{fmtPaisa(b.totalPaisa)}</td>
                    <td className="num text-[var(--brand)]">{fmtPaisa(b.advancePaisa)}</td>
                    <td className="num text-[var(--muted)]">{fmtPaisa(b.deliveredPaisa)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#f0eeea]">
                          <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${Math.min(100, pctDone)}%` }} />
                        </div>
                        <span className="text-[11px] text-[var(--muted)]">{pctDone}%</span>
                      </div>
                    </td>
                    <td>
                      {b.status === "OPEN" ? <span className="badge-amber">Open</span> :
                       b.status === "PARTIAL" ? <span className="badge-blue">Partial</span> :
                       b.status === "CLOSED" ? <span className="badge-green">Done</span> :
                       <span className="badge-gray">Cancelled</span>}
                    </td>
                  </tr>
                );
              })}
              {bookings.length === 0 ? <tr><td colSpan={8}><div className="empty">No bookings. <Link href="/bookings/new" className="link">Create one</Link></div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
