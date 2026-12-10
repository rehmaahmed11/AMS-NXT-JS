import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { supplierBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";
import { saveSupplier, toggleSupplier } from "../actions";
import SupplierForm from "../SupplierForm";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function SupplierDetail({
  params, searchParams,
}: { params: { id: string }; searchParams: { ok?: string; error?: string; edit?: string } }) {
  await pageUser("suppliers");
  const id = Number(params.id);
  const s = await prisma.supplier.findUnique({ where: { id } });
  if (!s) notFound();

  const [grns, payments] = await Promise.all([
    prisma.grn.findMany({ where: { supplierId: id }, orderBy: { date: "asc" } }),
    prisma.supplierPayment.findMany({ where: { supplierId: id }, orderBy: { date: "asc" } }),
  ]);
  const balance = await supplierBalance(id);

  const rows: { date: Date; kind: string; ref: string; debit: number; credit: number; href?: string }[] = [];
  if (s.openingBalancePaisa) rows.push({ date: s.openingBalanceDate ?? s.createdAt, kind: "Opening payable", ref: "—", debit: 0, credit: s.openingBalancePaisa });
  for (const g of grns) {
    if (g.isVoid) continue;
    rows.push({ date: g.date, kind: "GRN received", ref: g.grnNo, debit: g.totalPaisa, credit: 0, href: `/grn/${g.id}` });
  }
  for (const p of payments) {
    if (p.isVoid) continue;
    rows.push({ date: p.date, kind: `Payment · ${p.method}`, ref: p.reference || `#${p.id}`, debit: 0, credit: p.amountPaisa });
  }
  rows.sort((a, b) => a.date.getTime() - b.date.getTime());
  let run = 0;
  const withRun = rows.map((r) => { run += r.debit - r.credit; return { ...r, run }; });

  const paid = payments.filter((p) => !p.isVoid).reduce((a, b) => a + b.amountPaisa, 0);
  const bought = grns.filter((g) => !g.isVoid).reduce((a, b) => a + b.totalPaisa, 0);

  return (
    <div className="space-y-4">
      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/suppliers" className="text-[12px] text-[var(--muted)] hover:text-[var(--brand)]">Suppliers</Link>
            <span className="text-[#c9c5bc]">/</span>
            <h1 className="page-title">{s.name}</h1>
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--muted)]">{[s.phone, s.address].filter(Boolean).join(" · ") || "No contact details"}</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/grn/new?supplierId=${id}`} className="btn-primary btn-sm">Receive GRN</Link>
          <Link href={`/grn/payables?supplier=${id}`} className="btn-ghost btn-sm">Pay supplier</Link>
          <Link href={`/suppliers/${id}?edit=1`} className="btn-ghost btn-sm">Edit</Link>
          <form action={toggleSupplier}>
      <CsrfInput />
            <input type="hidden" name="id" value={id} />
            <button className="btn-ghost btn-sm">{s.isActive ? "Suspend" : "Restore"}</button>
          </form>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi">
          <div className="kpi-label">Payable</div>
          <div className={`kpi-value ${balance > 0 ? "text-[var(--danger)]" : ""}`}>{money(balance)}</div>
          <div className="kpi-sub">{balance > 0 ? "We owe supplier" : "Settled"}</div>
        </div>
        <div className="kpi"><div className="kpi-label">Total purchased</div><div className="kpi-value">{money(bought)}</div><div className="kpi-sub">{grns.filter(g=>!g.isVoid).length} GRNs</div></div>
        <div className="kpi"><div className="kpi-label">Total paid</div><div className="kpi-value text-[var(--success)]">{money(paid)}</div><div className="kpi-sub">{payments.filter(p=>!p.isVoid).length} payments</div></div>
      </div>

      {searchParams.edit === "1" ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Edit supplier</h2>
            <Link href={`/suppliers/${id}`} className="btn-ghost btn-sm">Cancel</Link>
          </div>
          <SupplierForm action={saveSupplier} today={dateInput(new Date())} initial={{
            id: s.id, name: s.name, phone: s.phone, address: s.address, notes: s.notes,
            openingBalance: (s.openingBalancePaisa / 100).toFixed(2),
            openingBalanceDate: dateInput(s.openingBalanceDate), isActive: s.isActive,
          }} />
        </div>
      ) : null}

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Account ledger</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Particulars</th><th>Reference</th><th className="num">Billed</th><th className="num">Paid</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {withRun.map((r, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap text-[12px] text-[var(--muted)]">{dateLabel(r.date)}</td>
                  <td>{r.href ? <Link href={r.href} className="hover:text-[var(--brand)]">{r.kind}</Link> : r.kind}</td>
                  <td className="font-mono text-[11px] text-[var(--muted)]">{r.ref}</td>
                  <td className="num">{r.debit ? fmtPaisa(r.debit) : ""}</td>
                  <td className="num">{r.credit ? fmtPaisa(r.credit) : ""}</td>
                  <td className="num font-semibold">{fmtPaisa(r.run)}</td>
                </tr>
              ))}
              {withRun.length === 0 ? <tr><td colSpan={6}><div className="empty">No activity yet</div></td></tr> : null}
            </tbody>
            <tfoot><tr className="bg-[var(--surface-subtle)] font-bold">
              <td colSpan={5} className="px-3 py-2 text-right text-[12px] uppercase tracking-wider text-[var(--muted)]">Closing payable</td>
              <td className="num px-3 py-2">{fmtPaisa(balance)}</td>
            </tr></tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
