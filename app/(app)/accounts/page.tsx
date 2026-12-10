import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { accountBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { saveAccount, toggleAccount, reconcileAccount } from "./actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function AccountsPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; edit?: string } }) {
  await pageUser("accounts");

  const [accounts, cats, recents] = await Promise.all([
    prisma.account.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }] }),
    prisma.accountCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.accountReconciliation.findMany({ orderBy: { date: "desc" }, take: 10 }),
  ]);
  const withBal = await Promise.all(accounts.map(async (a) => ({ ...a, balance: await accountBalance(prisma as never, a.id) })));
  const editing = searchParams.edit ? accounts.find((a) => a.id === Number(searchParams.edit)) : null;
  const operating = withBal.filter((a) => a.role === "OPERATING");
  const cashTotal = operating.filter((a) => a.kind === "CASH").reduce((s, a) => s + a.balance, 0);
  const bankTotal = operating.filter((a) => a.kind === "BANK").reduce((s, a) => s + a.balance, 0);
  const accName = new Map(accounts.map((a) => [a.id, a.name]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Accounts</h1>
          <p className="text-[13px] text-[var(--muted)]">Cash {money(cashTotal)} · Bank {money(bankTotal)}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/accounts/transfers" className="btn-ghost">Transfers</Link>
          <Link href="/accounts/payments" className="btn-ghost">Receipts &amp; payments</Link>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Total cash</div><div className="kpi-value">{money(cashTotal)}</div></div>
        <div className="kpi"><div className="kpi-label">Total bank</div><div className="kpi-value">{money(bankTotal)}</div></div>
        <div className="kpi"><div className="kpi-label">Company money</div><div className="kpi-value text-[var(--brand)]">{money(cashTotal + bankTotal)}</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Account balances</h2></div>
          <div className="scroll-x">
            <table className="table">
              <thead><tr><th>Account</th><th>Kind</th><th className="num">Balance</th><th>Status</th><th /></tr></thead>
              <tbody>
                {withBal.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link href={`/accounts/ledger/${a.id}`} className="font-medium hover:text-[var(--brand)]">{a.name}</Link>
                      {a.number ? <div className="font-mono text-[11px] text-[var(--muted)]">{a.number}</div> : null}
                    </td>
                    <td><span className={a.kind === "CASH" ? "badge-brick" : a.kind === "BANK" ? "badge-blue" : "badge-gray"}>{a.role === "OPERATING" ? a.kind : a.role.replace("_", " ")}</span></td>
                    <td className="num font-semibold">{a.balance < 0 ? <span className="text-[var(--danger)]">{fmtPaisa(a.balance)}</span> : fmtPaisa(a.balance)}</td>
                    <td>{a.isActive ? <span className="badge-green">Active</span> : <span className="badge-gray">Suspended</span>}</td>
                    <td className="text-right">{a.role === "OPERATING" ? <Link href={`/accounts?edit=${a.id}`} className="btn-ghost btn-sm">Edit</Link> : <span className="badge-gray">Reserved</span>}</td>
                  </tr>
                ))}
                {withBal.length === 0 ? <tr><td colSpan={5}><div className="empty">No accounts yet</div></td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <form action={saveAccount} className="card card-pad space-y-3">
      <CsrfInput />
            <h2 className="section-title">{editing ? `Edit: ${editing.name}` : "Add account"}</h2>
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <Field label="Name *"><input name="name" className="input" defaultValue={editing?.name} required /></Field>
            <Field label="Kind *">
              <select name="kind" className="select" defaultValue={editing?.kind ?? "CASH"}><option>CASH</option><option>BANK</option></select>
            </Field>
            <Field label="Account number"><input name="number" className="input" defaultValue={editing?.number} /></Field>
            <Field label="Category">
              <select name="categoryId" className="select" defaultValue={editing?.categoryId ?? ""}>
                <option value="">— none —</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Opening balance (Rs)"><input name="openingBalance" className="input num" inputMode="decimal" defaultValue={editing ? (editing.openingBalancePaisa / 100).toFixed(2) : ""} /></Field>
            <Field label="Opening date"><input type="date" name="openingBalanceDate" className="input" defaultValue={dateInput(editing?.openingBalanceDate) || dateInput(new Date())} /></Field>
            <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="isActive" defaultChecked={editing ? editing.isActive : true} className="h-4 w-4" /> Active</label>
            <SubmitButton>{editing ? "Save changes" : "Create account"}</SubmitButton>
            {editing ? <Link href="/accounts" className="btn-ghost btn-sm w-full">Cancel</Link> : null}
          </form>

          <form action={reconcileAccount} className="card card-pad space-y-3">
      <CsrfInput />
            <h2 className="section-title">Reconcile an account</h2>
            <Field label="Account *">
              <select name="accountId" className="select" required defaultValue="">
                <option value="">— pick —</option>
                {operating.filter((a) => a.isActive).map((a) => <option key={a.id} value={a.id}>{a.name} · book {fmtPaisa(a.balance)}</option>)}
              </select>
            </Field>
            <Field label="Actual counted (Rs) *"><input name="actual" className="input num" inputMode="decimal" required /></Field>
            <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
            <Field label="Notes"><input name="notes" className="input" /></Field>
            <SubmitButton>Reconcile</SubmitButton>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent reconciliations</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Account</th><th className="num">Book</th><th className="num">Counted</th><th className="num">Difference</th><th>Status</th></tr></thead>
            <tbody>
              {recents.map((r) => (
                <tr key={r.id}>
                  <td className="text-[12px]">{dateLabel(r.date)}</td>
                  <td>{accName.get(r.accountId)}</td>
                  <td className="num">{fmtPaisa(r.bookPaisa)}</td>
                  <td className="num">{fmtPaisa(r.actualPaisa)}</td>
                  <td className={`num font-semibold ${r.differencePaisa < 0 ? "text-[var(--danger)]" : r.differencePaisa > 0 ? "text-[var(--success)]" : ""}`}>{fmtPaisa(r.differencePaisa)}</td>
                  <td>{r.differencePaisa === 0 ? <span className="badge-green">Matched</span> : <span className="badge-blue">Adjusted</span>}</td>
                </tr>
              ))}
              {recents.length === 0 ? <tr><td colSpan={6}><div className="empty">No reconciliations yet</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
