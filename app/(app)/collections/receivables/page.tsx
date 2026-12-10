import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { clientBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { waiveOff } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function ReceivablesPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("collections");

  const [clients, promises] = await Promise.all([
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.paymentPromise.findMany({ where: { status: "OPEN" }, orderBy: { dueAt: "asc" } }),
  ]);
  const withBal = await Promise.all(clients.map(async (c) => ({ ...c, balance: await clientBalance(c.id) })));
  const owing = withBal.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance);
  const total = owing.reduce((a, b) => a + b.balance, 0);
  const promiseByClient = new Map(promises.map((p) => [p.clientId, p]));

  const aging = { d30: 0, d60: 0, older: 0, current: 0 };
  for (const c of owing) {
    const p = promiseByClient.get(c.id);
    if (!p) aging.current += c.balance;
    else {
      const days = Math.floor((Date.now() - p.dueAt.getTime()) / 864e5);
      if (days <= 0) aging.current += c.balance;
      else if (days <= 30) aging.d30 += c.balance;
      else if (days <= 60) aging.d60 += c.balance;
      else aging.older += c.balance;
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Receivables</h1>
          <p className="text-[13px] text-[var(--muted)]">{owing.length} clients owe {money(total)}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/collections/promises" className="btn-ghost">Promises</Link>
          <Link href="/accounts/payments?party=client" className="btn-primary">Receive payment</Link>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="kpi"><div className="kpi-label">Not yet due</div><div className="kpi-value">{money(aging.current)}</div></div>
        <div className="kpi"><div className="kpi-label">Overdue ≤ 30d</div><div className="kpi-value text-[var(--warning)]">{money(aging.d30)}</div></div>
        <div className="kpi"><div className="kpi-label">Overdue 31–60d</div><div className="kpi-value text-[#c05621]">{money(aging.d60)}</div></div>
        <div className="kpi"><div className="kpi-label">Overdue 60d+</div><div className="kpi-value text-[var(--danger)]">{money(aging.older)}</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Clients owing money</h2></div>
          <div className="scroll-x">
            <table className="table">
              <thead><tr><th>Client</th><th className="hidden sm:table-cell">Phone</th><th className="num">Owed</th><th className="hidden md:table-cell">Next promise</th><th /></tr></thead>
              <tbody>
                {owing.map((c) => {
                  const p = promiseByClient.get(c.id);
                  return (
                    <tr key={c.id}>
                      <td><Link href={`/clients/${c.id}`} className="font-medium hover:text-[var(--brand)]">{c.name}</Link></td>
                      <td className="hidden sm:table-cell text-[#35443e]">{c.phone || "—"}</td>
                      <td className="num font-semibold text-[var(--danger)]">{fmtPaisa(c.balance)}</td>
                      <td className="hidden md:table-cell text-[12px]">
                        {p ? (
                          <span className={p.dueAt < new Date() ? "text-[var(--danger)]" : "text-[var(--muted)]"}>
                            {fmtPaisa(p.amountPaisa)} on {dateLabel(p.dueAt)}
                          </span>
                        ) : <span className="text-[var(--muted)]">—</span>}
                      </td>
                      <td className="text-right"><Link href={`/accounts/payments?party=client&id=${c.id}`} className="btn-ghost btn-sm">Receive</Link></td>
                    </tr>
                  );
                })}
                {owing.length === 0 ? <tr><td colSpan={5}><div className="empty">Nothing outstanding — every client is settled</div></td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>

        <form action={waiveOff} className="card card-pad h-fit space-y-3">
      <CsrfInput />
          <h2 className="section-title">Waive off a balance</h2>
          <p className="text-[12px] text-[#8a8175]">
            A waive-off reduces what the client owes without any cash moving. It is not a refund.
          </p>
          <Field label="Client *">
            <select name="clientId" className="select" required defaultValue="">
              <option value="">— pick client —</option>
              {owing.map((c) => <option key={c.id} value={c.id}>{c.name} · {fmtPaisa(c.balance)}</option>)}
            </select>
          </Field>
          <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
          <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
          <Field label="Reason *"><input name="reason" className="input" required placeholder="Rounding, goodwill, dispute settled…" /></Field>
          <SubmitButton confirm="Waive this balance off? No cash will move.">Waive off</SubmitButton>
        </form>
      </div>
    </div>
  );
}
