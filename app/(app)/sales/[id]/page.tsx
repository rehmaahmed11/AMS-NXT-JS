import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa, money, pct } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";
import { voidSale, receiveOnSale } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function SaleDetail({
  params, searchParams,
}: { params: { id: string }; searchParams: { ok?: string; error?: string } }) {
  await pageUser("sales");
  const id = Number(params.id);
  const sale = await prisma.directSale.findUnique({ where: { id }, include: { items: true } });
  if (!sale) notFound();

  const [mats, accounts, settings, client, payments, booking] = await Promise.all([
    prisma.material.findMany({ select: { id: true, name: true, unit: true } }),
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.settings.findUnique({ where: { id: 1 } }),
    sale.clientId ? prisma.client.findUnique({ where: { id: sale.clientId } }) : null,
    prisma.accountTransaction.findMany({ where: { sourceType: "SALE", sourceId: id }, orderBy: { date: "asc" } }),
    sale.bookingId ? prisma.booking.findUnique({ where: { id: sale.bookingId } }) : null,
  ]);
  const matName = new Map(mats.map((m) => [m.id, m.name]));
  const margin = sale.totalPaisa - sale.costPaisa;

  return (
    <div className="space-y-4">
      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="flex flex-wrap items-start justify-between gap-3 no-print">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/sales" className="text-[12px] text-[var(--muted)] hover:text-[var(--brand)]">Sales</Link>
            <span className="text-[#c9c5bc]">/</span>
            <h1 className="font-mono text-lg font-bold tracking-tight">{sale.billNo}</h1>
            {sale.isVoid ? <span className="badge-red">Void</span> : sale.duePaisa > 0 ? <span className="badge-amber">Unpaid</span> : <span className="badge-green">Paid</span>}
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--muted)]">
            {dateLabel(sale.date)} · {sale.clientName} · {sale.category.replace("_", " ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/bills/${sale.id}?lang=EN`} className="btn-ghost btn-sm">Print bill</Link>
          <Link href={`/bills/${sale.id}?lang=UR`} className="btn-ghost btn-sm">اردو bill</Link>
          {!sale.isVoid && sale.clientId ? (
            <Link href={`/clients/${sale.clientId}`} className="btn-ghost btn-sm">Client ledger</Link>
          ) : null}
          {!sale.isVoid ? (
            <form action={voidSale}>
      <CsrfInput />
              <input type="hidden" name="id" value={id} />
              <button className="btn-danger btn-sm" formNoValidate>Void</button>
            </form>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4 no-print">
        <div className="kpi"><div className="kpi-label">Bill total</div><div className="kpi-value">{money(sale.totalPaisa)}</div></div>
        <div className="kpi"><div className="kpi-label">Received</div><div className="kpi-value text-[var(--success)]">{money(sale.paidNowPaisa)}</div><div className="kpi-sub">{money(sale.advanceAppliedPaisa)} from booking advance</div></div>
        <div className="kpi"><div className="kpi-label">Outstanding</div><div className={`kpi-value ${sale.duePaisa > 0 ? "text-[var(--danger)]" : ""}`}>{money(sale.duePaisa)}</div></div>
        <div className="kpi"><div className="kpi-label">Gross margin</div><div className="kpi-value text-[var(--success)]">{money(margin)}</div><div className="kpi-sub">{pct(margin, sale.totalPaisa)}% · FIFO cost {money(sale.costPaisa)}</div></div>
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Items</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th><th className="num">Cost (FIFO)</th><th className="num">Margin</th></tr></thead>
            <tbody>
              {sale.items.map((it) => (
                <tr key={it.id}>
                  <td className="font-medium">{it.unit === "SERVICE" ? "Service" : matName.get(it.materialId) ?? `#${it.materialId}`}</td>
                  <td className="num">{it.unit === "SERVICE" ? "—" : fmtMicro(it.qtyMicro, it.unit)}</td>
                  <td className="num">{fmtPaisa(it.ratePaisa)}</td>
                  <td className="num font-semibold">{fmtPaisa(it.amountPaisa)}</td>
                  <td className="num text-[var(--muted)]">{fmtPaisa(it.costPaisa)}</td>
                  <td className="num text-[var(--success)]">{fmtPaisa(it.amountPaisa - it.costPaisa)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[var(--surface-subtle)]">
                <td colSpan={3} className="px-3 py-2 text-right text-[12px] uppercase tracking-wider text-[var(--muted)]">Subtotal</td>
                <td className="num px-3 py-2 font-bold">{fmtPaisa(sale.subtotalPaisa)}</td>
                <td className="num px-3 py-2">{fmtPaisa(sale.costPaisa)}</td>
                <td className="num px-3 py-2">{fmtPaisa(sale.subtotalPaisa - sale.costPaisa)}</td>
              </tr>
              {sale.discountPaisa ? (
                <tr><td colSpan={3} className="px-3 py-1 text-right text-[12px] text-[var(--muted)]">Discount</td><td className="num px-3 py-1 text-[var(--danger)]">−{fmtPaisa(sale.discountPaisa)}</td><td colSpan={2} /></tr>
              ) : null}
              {sale.freightPaisa ? (
                <tr><td colSpan={3} className="px-3 py-1 text-right text-[12px] text-[var(--muted)]">Delivery charge</td><td className="num px-3 py-1">{fmtPaisa(sale.freightPaisa)}</td><td colSpan={2} /></tr>
              ) : null}
              <tr className="bg-[var(--ink)] text-white"><td colSpan={3} className="px-3 py-2 text-right text-[12px] font-bold uppercase tracking-wider">Bill total</td><td className="num px-3 py-2 font-bold">{fmtPaisa(sale.totalPaisa)}</td><td colSpan={2} /></tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 no-print">
        <div className="card card-pad space-y-3">
          <h2 className="section-title">Take a payment</h2>
          {sale.duePaisa <= 0 || sale.isVoid ? (
            <p className="text-[13px] text-[var(--muted)]">
              {sale.isVoid ? "This bill is void." : "This bill is fully settled."}
            </p>
          ) : (
            <form action={receiveOnSale} className="space-y-3">
      <CsrfInput />
              <input type="hidden" name="id" value={id} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Amount (Rs) *</label>
                  <input name="amount" className="input num" inputMode="decimal" defaultValue={(sale.duePaisa / 100).toFixed(2)} required />
                </div>
                <div>
                  <label className="label">Date</label>
                  <input type="date" name="date" className="input" defaultValue={dateInput(new Date())} />
                </div>
              </div>
              <div>
                <label className="label">Into account *</label>
                <select name="accountId" className="select" required defaultValue="">
                  <option value="">— pick account —</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
                </select>
              </div>
              <div>
                <label className="label">Notes</label>
                <input name="notes" className="input" />
              </div>
              <button className="btn-primary w-full">Post receipt</button>
            </form>
          )}
        </div>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Money movement on this bill</h2></div>
          <table className="table">
            <thead><tr><th>Date</th><th>Type</th><th className="num">Amount</th><th>Status</th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="text-[12px]">{dateLabel(p.date)}</td>
                  <td>{p.direction === "IN" ? "Receipt" : "Refund"} · {p.method}</td>
                  <td className="num font-semibold">{fmtPaisa(p.amountPaisa)}</td>
                  <td>{p.isVoid ? <span className="badge-red">Void</span> : <span className="badge-green">Posted</span>}</td>
                </tr>
              ))}
              {payments.length === 0 ? <tr><td colSpan={4}><div className="empty">No money posted against this bill</div></td></tr> : null}
            </tbody>
          </table>
          <div className="border-t border-[var(--surface-sunken)] px-4 py-3 text-[12px] text-[var(--muted)]">
            {sale.bookingId && booking ? (
              <div>Delivers booking <Link href={`/bookings/${booking.id}`} className="link">{booking.bookingNo}</Link>. The advance is a liability, not revenue.</div>
            ) : null}
            {sale.notes ? <div className="mt-1">{sale.notes}</div> : null}
            {sale.vehicleNo ? <div className="mt-1">Vehicle: {sale.vehicleNo}</div> : null}
          </div>
        </div>
      </div>

      <div className="card card-pad text-[12px] text-[var(--muted)] no-print">
        <b>Bill identity:</b> {sale.billNo} · issued {dateLabel(sale.date)} · {sale.createdBy || "system"}
        {client ? ` · ${client.name}` : ""}
        {settings?.companyName ? ` · ${settings.companyName}` : ""}
      </div>
    </div>
  );
}
