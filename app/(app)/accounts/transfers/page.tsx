import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { accountBalance } from "@/lib/ledger";
import { fmtPaisa } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { transferMoney, voidTransfer } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function TransfersPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("accounts");
  const accounts = await prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } });
  const withBal = await Promise.all(accounts.map(async (a) => ({ ...a, balance: await accountBalance(prisma as never, a.id) })));
  const nameOf = new Map(accounts.map((a) => [a.id, a.name]));
  const transfers = await prisma.accountTransfer.findMany({
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: 30,
  });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Account transfers</h1>
          <p className="text-[13px] text-[var(--muted)]">Moving money between accounts creates and destroys nothing.</p>
        </div>
        <Link href="/accounts" className="btn-ghost btn-sm">← Accounts</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-4 lg:grid-cols-2">
        <form action={transferMoney} className="card card-pad space-y-3">
      <CsrfInput />
          <h2 className="section-title">New transfer</h2>
          <Field label="From *">
            <select name="fromId" className="select" required defaultValue="">
              <option value="">— source account —</option>
              {withBal.map((a) => <option key={a.id} value={a.id}>{a.name} · {fmtPaisa(a.balance)}</option>)}
            </select>
          </Field>
          <Field label="To *">
            <select name="toId" className="select" required defaultValue="">
              <option value="">— destination account —</option>
              {withBal.map((a) => <option key={a.id} value={a.id}>{a.name} · {fmtPaisa(a.balance)}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
            <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
          </div>
          <Field label="Reference"><input name="reference" className="input" placeholder="Slip / cheque no." /></Field>
          <Field label="Notes"><input name="notes" className="input" /></Field>
          <SubmitButton>Post transfer</SubmitButton>
        </form>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent transfers</h2></div>
          <div className="divide-y divide-[var(--surface-sunken)]">
            {transfers.map((t) => (
              <div key={t.id} className={`flex items-center justify-between gap-3 px-4 py-2 ${t.isVoid ? "opacity-50" : ""}`}>
                <div>
                  <div className="text-[13px]">{nameOf.get(t.fromAccountId) ?? "—"} → {nameOf.get(t.toAccountId) ?? "—"}</div>
                  <div className="text-[11px] text-[var(--muted)]">{dateLabel(t.date)}{t.reference ? ` · ${t.reference}` : ""}{t.notes ? ` · ${t.notes}` : ""}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold tabular-nums">{fmtPaisa(t.amountPaisa)}</span>
                  {t.isVoid ? <span className="badge-red">Void</span> : (
                    <form action={voidTransfer}>
      <CsrfInput /><input type="hidden" name="id" value={t.id} /><button className="btn-ghost btn-sm">Reverse</button></form>
                  )}
                </div>
              </div>
            ))}
            {transfers.length === 0 ? <div className="empty">No transfers yet</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
