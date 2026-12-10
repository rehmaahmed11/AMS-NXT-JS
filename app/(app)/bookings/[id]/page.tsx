import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa, money } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { dateLabel } from "@/lib/helpers";
import { Banner, Field } from "@/components/ui";
import { cancelBooking } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function BookingDetail({
  params, searchParams,
}: { params: { id: string }; searchParams: { ok?: string; error?: string } }) {
  await pageUser("bookings");
  const id = Number(params.id);
  const b = await prisma.booking.findUnique({
    where: { id },
    include: { items: true, allocations: true },
  });
  if (!b) notFound();

  const [client, mats, accounts, sales, settings, advanceApplications] = await Promise.all([
    prisma.client.findUnique({ where: { id: b.clientId } }),
    prisma.material.findMany({ select: { id: true, name: true } }),
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.directSale.findMany({ where: { bookingId: id }, orderBy: { date: "asc" } }),
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.bookingAdvanceAllocation.findMany({ where: { bookingId: id } }),
  ]);
  const mName = new Map(mats.map((m) => [m.id, m.name]));
  const canDeliver = b.status === "OPEN" || b.status === "PARTIAL";
  const remainingValue = Math.max(0, b.totalPaisa - b.deliveredPaisa);
  const advanceAvailable = Math.max(0, Math.min(remainingValue, b.advancePaisa - b.deliveredPaisa));
  const advanceApplied = advanceApplications.reduce((sum, row) => sum + Math.max(0, row.amountPaisa - row.reversedPaisa), 0);

  return (
    <div className="space-y-4">
      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/bookings" className="text-[12px] text-[var(--muted)] hover:text-[var(--brand)]">Bookings</Link>
            <span className="text-[#c9c5bc]">/</span>
            <h1 className="font-mono text-lg font-bold tracking-tight">{b.bookingNo}</h1>
            {b.status === "OPEN" ? <span className="badge-amber">Open</span> :
             b.status === "PARTIAL" ? <span className="badge-blue">Partial</span> :
             b.status === "CLOSED" ? <span className="badge-green">Completed</span> :
             <span className="badge-gray">Cancelled</span>}
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--muted)]">{dateLabel(b.date)} · {client?.name ?? "—"}</p>
        </div>
        <div className="flex gap-2">
          {canDeliver ? (
            <Link href={`/sales/new?bookingId=${id}&clientId=${b.clientId}`} className="btn-primary btn-sm">
              Deliver against booking
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="kpi"><div className="kpi-label">Booking value</div><div className="kpi-value">{money(b.totalPaisa)}</div></div>
        <div className="kpi"><div className="kpi-label">Advance available</div><div className="kpi-value text-[var(--brand)]">{money(advanceAvailable)}</div><div className="kpi-sub">{money(advanceApplied)} applied · liability, not revenue</div></div>
        <div className="kpi"><div className="kpi-label">Delivered value</div><div className="kpi-value">{money(b.deliveredPaisa)}</div><div className="kpi-sub">Recognised as sales</div></div>
        <div className="kpi"><div className="kpi-label">Still to deliver</div><div className="kpi-value">{money(Math.max(0, remainingValue))}</div></div>
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Booked materials</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Material</th><th className="num">Booked</th><th className="num">Delivered</th><th className="num">Remaining</th><th className="num">Rate</th><th className="num">Value</th><th>Progress</th></tr></thead>
            <tbody>
              {b.items.map((it) => {
                const remaining = it.qtyMicro - it.allocatedMicro;
                const p = it.qtyMicro ? Math.round((it.allocatedMicro / it.qtyMicro) * 100) : 0;
                return (
                  <tr key={it.id}>
                    <td className="font-medium">{mName.get(it.materialId)}</td>
                    <td className="num">{fmtMicro(it.qtyMicro, it.unit)}</td>
                    <td className="num text-[var(--success)]">{fmtMicro(it.allocatedMicro, it.unit)}</td>
                    <td className="num">{remaining > 0 ? fmtMicro(remaining, it.unit) : <span className="text-[var(--muted)]">—</span>}</td>
                    <td className="num">{fmtPaisa(it.ratePaisa)}</td>
                    <td className="num font-semibold">{fmtPaisa(it.amountPaisa)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#f0eeea]">
                          <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${Math.min(100, p)}%` }} />
                        </div>
                        <span className="text-[11px] text-[var(--muted)]">{p}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Deliveries (sales posted)</h2></div>
          <table className="table">
            <thead><tr><th>Bill</th><th>Date</th><th className="num">Total</th></tr></thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono text-[12px]"><Link href={`/sales/${s.id}`} className="link">{s.billNo}</Link></td>
                  <td className="text-[12px]">{dateLabel(s.date)}</td>
                  <td className="num">{fmtPaisa(s.totalPaisa)}</td>
                </tr>
              ))}
              {sales.length === 0 ? <tr><td colSpan={3}><div className="empty">Nothing delivered yet</div></td></tr> : null}
            </tbody>
          </table>
        </div>

        <div className="card card-pad space-y-3">
          <h2 className="section-title">Cancel this booking</h2>
          {b.status === "CANCELLED" ? (
            <p className="text-[13px] text-[var(--muted)]">This booking is already cancelled.</p>
          ) : b.allocations.length ? (
            <p className="text-[13px] text-[var(--muted)]">Goods were already delivered. Revert those sales before cancelling.</p>
          ) : (
            <form action={cancelBooking} className="space-y-3">
      <CsrfInput />
              <input type="hidden" name="id" value={id} />
              <div className="rounded-lg bg-[var(--warning-soft)] px-3 py-2 text-[12px] text-[var(--warning)]">
                Cancelling refunds the advance of {fmtPaisa(b.advancePaisa)} and releases the booking.
              </div>
              {b.advancePaisa > 0 ? (
                <Field label="Refund from account *">
                  <select name="accountId" className="select" required defaultValue="">
                    <option value="">— pick account —</option>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
                  </select>
                </Field>
              ) : null}
              <button className="btn-danger w-full" formNoValidate>Cancel booking &amp; refund</button>
            </form>
          )}
          {b.notes ? <p className="border-t border-[var(--surface-sunken)] pt-2 text-[12px] text-[var(--muted)]">{b.notes}</p> : null}
          {settings?.companyName ? <p className="text-[11px] text-[var(--faint)]">{settings.companyName}</p> : null}
        </div>
      </div>
    </div>
  );
}
