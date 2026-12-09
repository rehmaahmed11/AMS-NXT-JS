import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

type Row = {
  date: Date;
  kind: string;
  ref: string;
  party: string;
  inPaisa: number;
  outPaisa: number;
  href?: string;
  note?: string;
};

export default async function RegisterPage({
  searchParams,
}: { searchParams: { from?: string; to?: string; kind?: string } }) {
  await pageUser("reports");
  const from = searchParams.from ? new Date(searchParams.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const to = searchParams.to ? new Date(new Date(searchParams.to).getTime() + 864e5 - 1) : new Date();
  const kindFilter = searchParams.kind || "ALL";

  const [sales, grns, supPays, txs, cashflow, returns, booking, clients, suppliers] = await Promise.all([
    prisma.directSale.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.grn.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.supplierPayment.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.accountTransaction.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.cashFlowEntry.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.materialReturn.findMany({ where: { isVoid: false, date: { gte: from, lte: to } } }),
    prisma.booking.findMany({ where: { date: { gte: from, lte: to } } }),
    prisma.client.findMany({ select: { id: true, name: true } }),
    prisma.supplier.findMany({ select: { id: true, name: true } }),
  ]);
  const cName = new Map(clients.map((c) => [c.id, c.name]));
  const sName = new Map(suppliers.map((s) => [s.id, s.name]));

  const rows: Row[] = [];

  for (const s of sales) {
    rows.push({ date: s.date, kind: "Sale", ref: s.billNo, party: s.clientName, inPaisa: s.totalPaisa, outPaisa: 0, href: `/sales/${s.id}`, note: s.category.replace("_", " ") });
  }
  for (const g of grns) {
    rows.push({ date: g.date, kind: "GRN", ref: g.grnNo, party: sName.get(g.supplierId) ?? "", inPaisa: 0, outPaisa: g.totalPaisa, href: `/grn/${g.id}`, note: "supplier credit" });
  }
  for (const p of supPays) {
    rows.push({ date: p.date, kind: "Supplier payment", ref: p.reference || `#${p.id}`, party: sName.get(p.supplierId) ?? "", inPaisa: 0, outPaisa: p.amountPaisa, note: p.method });
  }
  for (const r of returns) {
    rows.push({ date: r.date, kind: "Return", ref: r.returnNo, party: r.clientId ? cName.get(r.clientId) ?? "" : "", inPaisa: 0, outPaisa: r.totalPaisa, note: r.reason });
  }
  for (const b of booking) {
    rows.push({ date: b.date, kind: "Booking", ref: b.bookingNo, party: cName.get(b.clientId) ?? "", inPaisa: b.advancePaisa, outPaisa: 0, href: `/bookings/${b.id}`, note: `advance held · ${b.status}` });
  }
  for (const c of cashflow) {
    rows.push({ date: c.date, kind: "Cash flow", ref: `#${c.id}`, party: c.description, inPaisa: 0, outPaisa: c.amountPaisa, note: "operating" });
  }

  // receipts against sales are already in sales totals; only show non-sale money here
  const manualTxs = txs.filter((t) => !["SALE", "SUPPLIER_PAYMENT", "CASHFLOW"].includes(t.sourceType));
  for (const t of manualTxs) {
    const party =
      t.partyType === "CLIENT" ? cName.get(t.partyId ?? 0) ?? ""
      : t.partyType === "SUPPLIER" ? sName.get(t.partyId ?? 0) ?? ""
      : t.notes || t.reference;
    rows.push({
      date: t.date,
      kind: t.sourceType.replace("_", " ") || "Movement",
      ref: t.reference || `#${t.id}`,
      party: party ?? "",
      inPaisa: t.direction === "IN" ? t.amountPaisa : 0,
      outPaisa: t.direction === "OUT" ? t.amountPaisa : 0,
      note: t.method,
    });
  }

  const filtered = kindFilter === "ALL" ? rows : rows.filter((r) => r.kind === kindFilter);
  filtered.sort((a, b) => a.date.getTime() - b.date.getTime());
  const kinds = [...new Set(rows.map((r) => r.kind))];
  const totalIn = filtered.reduce((a, b) => a + b.inPaisa, 0);
  const totalOut = filtered.reduce((a, b) => a + b.outPaisa, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Unified register</h1>
          <p className="text-[13px] text-[var(--muted)]">
            {dateLabel(from)} → {dateLabel(to)} · {filtered.length} entries
          </p>
        </div>
        <form action="/reports/register" className="flex flex-wrap items-end gap-2">
          <div><label className="label">From</label><input type="date" name="from" defaultValue={dateInput(from)} className="input w-36" /></div>
          <div><label className="label">To</label><input type="date" name="to" defaultValue={dateInput(to)} className="input w-36" /></div>
          <div>
            <label className="label">Kind</label>
            <select name="kind" defaultValue={kindFilter} className="select w-40">
              <option value="ALL">All kinds</option>
              {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
          <button className="btn-ghost">Apply</button>
        </form>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Money in</div><div className="kpi-value text-[var(--success)]">{fmtPaisa(totalIn)}</div></div>
        <div className="kpi"><div className="kpi-label">Money out</div><div className="kpi-value text-[var(--danger)]">{fmtPaisa(totalOut)}</div></div>
        <div className="kpi"><div className="kpi-label">Net</div><div className="kpi-value">{fmtPaisa(totalIn - totalOut)}</div></div>
      </div>

      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--muted)]">
        Source documents, party obligations, stock movements and money postings are different things. This register
        lists them side by side so they can be read together — never summed as if they were one number.
      </div>

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Kind</th><th>Reference</th><th>Party / detail</th><th className="num">In</th><th className="num">Out</th></tr></thead>
            <tbody>
              {filtered.map((r, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap text-[12px] text-[var(--muted)]">{dateLabel(r.date)}</td>
                  <td><span className="badge-gray">{r.kind}</span></td>
                  <td className="font-mono text-[11px]">
                    {r.href ? <Link href={r.href} className="link">{r.ref}</Link> : r.ref}
                  </td>
                  <td className="max-w-[220px] truncate">
                    {r.party}
                    {r.note ? <span className="text-[11px] text-[var(--muted)]"> · {r.note}</span> : null}
                  </td>
                  <td className="num text-[var(--success)]">{r.inPaisa ? fmtPaisa(r.inPaisa) : ""}</td>
                  <td className="num text-[var(--danger)]">{r.outPaisa ? fmtPaisa(r.outPaisa) : ""}</td>
                </tr>
              ))}
              {filtered.length === 0 ? <tr><td colSpan={6}><div className="empty">Nothing in this period</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
