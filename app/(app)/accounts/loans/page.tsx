import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { loanBalance, accountBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { saveLoanParty, addLoanMovement } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function LoansPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("loans");
  const [parties, accounts, movements] = await Promise.all([
    prisma.loanParty.findMany({ orderBy: { name: "asc" } }),
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.loanMovement.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 40 }),
  ]);
  const withBal = await Promise.all(parties.map(async (p) => ({ ...p, balance: await loanBalance(p.id) })));
  const withAccBal = await Promise.all(accounts.map(async (a) => ({ ...a, balance: await accountBalance(prisma as never, a.id) })));
  const pName = new Map(parties.map((p) => [p.id, p.name]));
  const aName = new Map(accounts.map((a) => [a.id, a.name]));
  const totalBorrowed = withBal.filter((p) => p.balance > 0).reduce((a, b) => a + b.balance, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Loans</h1>
          <p className="text-[13px] text-[var(--muted)]">{money(totalBorrowed)} owed on loans</p>
        </div>
        <Link href="/accounts" className="btn-ghost">← Accounts</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Loan parties</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Party</th><th className="hidden sm:table-cell">Phone</th><th className="num">Owed</th></tr></thead>
            <tbody>
              {withBal.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium">{p.name}</td>
                  <td className="hidden sm:table-cell text-[#35443e]">{p.phone || "—"}</td>
                  <td className="num font-semibold">{p.balance > 0 ? <span className="text-[var(--danger)]">{fmtPaisa(p.balance)}</span> : <span className="text-[var(--muted)]">0.00</span>}</td>
                </tr>
              ))}
              {withBal.length === 0 ? <tr><td colSpan={3}><div className="empty">No loan parties</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <form action={saveLoanParty} className="card card-pad space-y-3">
      <CsrfInput />
          <h2 className="section-title">Add loan party</h2>
          <Field label="Name *"><input name="name" className="input" required /></Field>
          <Field label="Phone"><input name="phone" className="input" /></Field>
          <Field label="Opening balance (Rs)"><input name="openingBalance" className="input num" inputMode="decimal" /></Field>
          <SubmitButton>Add party</SubmitButton>
        </form>

        <form action={addLoanMovement} className="card card-pad space-y-3">
      <CsrfInput />
          <h2 className="section-title">Record movement</h2>
          <Field label="Party *">
            <select name="partyId" className="select" required defaultValue="">
              <option value="">— pick —</option>
              {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Direction *">
            <select name="direction" className="select" defaultValue="RECEIVED">
              <option value="RECEIVED">Money received (borrowed)</option>
              <option value="PAID">Money paid (repaid)</option>
            </select>
          </Field>
          <Field label="Account *">
            <select name="accountId" className="select" required defaultValue="">
              <option value="">— pick —</option>
              {withAccBal.map((a) => <option key={a.id} value={a.id}>{a.name} · {fmtPaisa(a.balance)}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
            <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
          </div>
          <Field label="Notes"><input name="notes" className="input" /></Field>
          <SubmitButton>Post movement</SubmitButton>
        </form>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent movements</h2></div>
          <div className="divide-y divide-[var(--surface-sunken)] max-h-[400px] overflow-y-auto">
            {movements.map((m) => (
              <div key={m.id} className="clamp flex items-center justify-between px-4 py-2">
                <div>
                  <div className="text-[13px]">{pName.get(m.partyId)}</div>
                  <div className="text-[11px] text-[var(--muted)]">{dateLabel(m.date)} · {m.direction === "RECEIVED" ? "borrowed" : "repaid"} · {aName.get(m.accountId ?? 0) ?? "—"}</div>
                </div>
                <span className={`text-[13px] font-semibold tabular-nums ${m.direction === "RECEIVED" ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>{fmtPaisa(m.amountPaisa)}</span>
              </div>
            ))}
            {movements.length === 0 ? <div className="empty">No movements yet</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
