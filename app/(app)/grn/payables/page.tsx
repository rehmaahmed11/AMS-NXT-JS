import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { supplierBalance } from "@/lib/ledger";
import { grnPaidTx, supplierAdvanceAvailableTx } from "@/lib/supplier-ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { paySupplier, voidSupplierPayment } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function PayablesPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; supplier?: string } }) {
  await pageUser("grn");

  const suppliers = await prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  const accounts = await prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } });
  const withBal = await Promise.all(suppliers.map(async (s) => ({ ...s, balance: await supplierBalance(s.id) })));

  const selectedId = Number(searchParams.supplier || 0);
  const openGrns = selectedId
    ? await prisma.grn.findMany({ where: { supplierId: selectedId, isVoid: false }, orderBy: { date: "asc" } })
    : [];
  const grnOpen = await Promise.all(openGrns.map(async (grn) => ({ ...grn, openPaisa: Math.max(0, grn.totalPaisa - await grnPaidTx(prisma, grn.id)) })));
  const advanceAvailable = selectedId ? await supplierAdvanceAvailableTx(prisma, selectedId) : 0;
  const payments = await prisma.supplierPayment.findMany({
    where: { isVoid: false },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: 25,
  });
  const supName = new Map(suppliers.map((s) => [s.id, s.name]));
  const totalPayable = withBal.reduce((a, b) => a + Math.max(0, b.balance), 0);
  const totalAdvances = withBal.reduce((a, b) => a + Math.max(0, -b.balance), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Purchase payables</h1>
          <p className="text-[13px] text-[var(--muted)]">{money(totalPayable)} owed across {withBal.filter((s) => s.balance > 0).length} suppliers{totalAdvances ? ` · ${money(totalAdvances)} supplier advances` : ""}</p>
        </div>
        <Link href="/grn" className="btn-ghost">← GRNs</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Supplier balances</h2></div>
          <div className="scroll-x">
            <table className="table">
              <thead><tr><th>Supplier</th><th className="num">Payable</th><th /></tr></thead>
              <tbody>
                {withBal.map((s) => (
                  <tr key={s.id} className={selectedId === s.id ? "bg-[var(--brand-soft)]/40" : ""}>
                    <td><Link href={`/suppliers/${s.id}`} className="font-medium hover:text-[var(--brand)]">{s.name}</Link></td>
                    <td className="num font-semibold">{s.balance > 0 ? <span className="text-[var(--danger)]">{fmtPaisa(s.balance)}</span> : s.balance < 0 ? <span className="text-[var(--success)]">{fmtPaisa(-s.balance)} advance</span> : <span className="text-[var(--muted)]">0.00</span>}</td>
                    <td className="text-right"><Link href={`/grn/payables?supplier=${s.id}`} className="btn-ghost btn-sm">Select</Link></td>
                  </tr>
                ))}
                {withBal.length === 0 ? <tr><td colSpan={3}><div className="empty">No suppliers</div></td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>

        <form action={paySupplier} className="card card-pad h-fit space-y-3">
      <CsrfInput />
          <h2 className="section-title">Record a payment</h2>
          <Field label="Supplier *">
            <select name="supplierId" className="select" required defaultValue={selectedId || ""}>
              <option value="">— pick supplier —</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          {grnOpen.some((grn) => grn.openPaisa > 0) ? (
            <Field label="Against GRN (optional)">
              <select name="grnId" className="select" defaultValue="">
                <option value="">— oldest outstanding first —</option>
                {grnOpen.filter((grn) => grn.openPaisa > 0).map((grn) => <option key={grn.id} value={grn.id}>{grn.grnNo} · {fmtPaisa(grn.openPaisa)} due</option>)}
              </select>
            </Field>
          ) : null}
          {advanceAvailable > 0 ? <div className="rounded-lg bg-[var(--success-soft)] px-3 py-2 text-[12px] text-[var(--success)]">{money(advanceAvailable)} unapplied advance will settle new GRNs automatically.</div> : null}
          <label className="flex items-start gap-2 text-[12px] text-[var(--muted)]"><input type="checkbox" name="isAdvance" className="mt-0.5 h-4 w-4" /> Record an explicit supplier advance. Use this only when the payment exceeds the current payable; the excess stays as supplier credit.</label>
          <Field label="Pay from *">
            <select name="accountId" className="select" required defaultValue="">
              <option value="">— pick account —</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
            <Field label="Method">
              <select name="method" className="select" defaultValue="BANK"><option>CASH</option><option>BANK</option><option>CHEQUE</option></select>
            </Field>
          </div>
          <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
          <Field label="Reference"><input name="reference" className="input" placeholder="Cheque / FT no." /></Field>
          <Field label="Notes"><input name="notes" className="input" /></Field>
          <SubmitButton pendingText="Posting…">Post payment</SubmitButton>
          <p className="text-[11px] text-[var(--muted)]">
            A supplier payment settles an obligation. It is not a second expense.
          </p>
        </form>
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent supplier payments</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Supplier</th><th className="hidden sm:table-cell">Method</th><th className="hidden md:table-cell">Reference</th><th className="num">Amount</th><th /></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap text-[12px]">{dateLabel(p.date)}</td>
                  <td>{supName.get(p.supplierId) ?? "—"}</td>
                  <td className="hidden sm:table-cell"><span className="badge-gray">{p.method}</span></td>
                  <td className="hidden md:table-cell font-mono text-[11px] text-[var(--muted)]">{p.reference || "—"}</td>
                  <td className="num font-semibold">{fmtPaisa(p.amountPaisa)}</td>
                  <td className="text-right">
                    <form action={voidSupplierPayment}>
      <CsrfInput />
                      <input type="hidden" name="id" value={p.id} />
                      <button className="btn-ghost btn-sm">Void</button>
                    </form>
                  </td>
                </tr>
              ))}
              {payments.length === 0 ? <tr><td colSpan={6}><div className="empty">No payments yet</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
