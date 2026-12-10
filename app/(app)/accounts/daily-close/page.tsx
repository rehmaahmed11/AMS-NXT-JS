import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { accountBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { closeDay, resolveDifference, lockDay, unlockDay } from "./actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function DailyClosePage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; date?: string } }) {
  await pageUser("accounts");
  const day = searchParams.date ? new Date(searchParams.date) : new Date();

  const [accounts, diffs, locks, positions] = await Promise.all([
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.cashDayDifference.findMany({ orderBy: [{ positionDate: "desc" }, { id: "desc" }], take: 30 }),
    prisma.cashDayLock.findMany({ orderBy: { lockDate: "desc" }, take: 10 }),
    prisma.cashDayAccountPosition.findMany({ orderBy: [{ positionDate: "desc" }], take: 30 }),
  ]);
  const dayEnd = new Date(day.getTime() + 864e5 - 1);
  const withBal = await Promise.all(accounts.map(async (a) => ({ ...a, balance: await accountBalance(prisma as never, a.id, dayEnd) })));
  const aName = new Map(accounts.map((a) => [a.id, a.name]));
  const openDiffs = diffs.filter((d) => d.status === "OPEN");
  const totalShort = openDiffs.filter((d) => d.kind === "SHORT").reduce((a, b) => a + b.amountPaisa, 0);
  const totalOver = openDiffs.filter((d) => d.kind === "OVER").reduce((a, b) => a + b.amountPaisa, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Daily close</h1>
          <p className="text-[13px] text-[var(--muted)]">Count what is there. Expected comes from the books, not the other way round.</p>
        </div>
        <Link href="/accounts" className="btn-ghost">← Accounts</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Open shortages</div><div className="kpi-value text-[var(--danger)]">{money(totalShort)}</div></div>
        <div className="kpi"><div className="kpi-label">Open overages</div><div className="kpi-value text-[var(--warning)]">{money(totalOver)}</div></div>
        <div className="kpi"><div className="kpi-label">Open differences</div><div className="kpi-value">{openDiffs.length}</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <div className="space-y-4">
          <form action={closeDay} className="card card-pad space-y-3">
      <CsrfInput />
            <h2 className="section-title">Close a day</h2>
            <Field label="Date *"><input type="date" name="date" className="input" defaultValue={dateInput(day)} required /></Field>
            <Field label="Account *">
              <select name="accountId" className="select" required defaultValue="">
                <option value="">— pick account —</option>
                {withBal.map((a) => <option key={a.id} value={a.id}>{a.name} · book {fmtPaisa(a.balance)}</option>)}
              </select>
            </Field>
            <Field label="Counted in drawer (Rs) *" hint="Enter the real counted amount, including zero">
              <input name="counted" className="input num" inputMode="decimal" required />
            </Field>
            <Field label="Notes"><input name="notes" className="input" placeholder="Explanation for any difference" /></Field>
            <SubmitButton>Close day</SubmitButton>
          </form>

          <form action={lockDay} className="card card-pad space-y-3">
      <CsrfInput />
            <h2 className="section-title">Lock a day</h2>
            <Field label="Date *"><input type="date" name="date" className="input" defaultValue={dateInput(day)} required /></Field>
            <Field label="Notes"><input name="notes" className="input" /></Field>
            <SubmitButton>Lock day</SubmitButton>
          </form>
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Differences</h2></div>
            <div className="scroll-x">
              <table className="table">
                <thead><tr><th>Date</th><th>Account</th><th>Kind</th><th className="num">Amount</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {diffs.map((d) => (
                    <tr key={d.id}>
                      <td className="whitespace-nowrap text-[12px]">{dateLabel(d.positionDate)}</td>
                      <td className="text-[12px]">{aName.get(d.accountId)}</td>
                      <td>{d.kind === "SHORT" ? <span className="badge-red">Short</span> : <span className="badge-amber">Over</span>}</td>
                      <td className="num font-semibold">{fmtPaisa(d.amountPaisa)}</td>
                      <td>{d.status === "OPEN" ? <span className="badge-amber">Open</span> : <span className="badge-green">Posted</span>}</td>
                      <td className="text-right">
                        {d.status === "OPEN" ? (
                          <form action={resolveDifference}>
      <CsrfInput />
                            <input type="hidden" name="id" value={d.id} />
                            <input type="hidden" name="accountId" value={d.accountId} />
                            <button className="btn-ghost btn-sm">Post adjustment</button>
                          </form>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                  {diffs.length === 0 ? <tr><td colSpan={6}><div className="empty">No differences recorded — that is a good sign</div></td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="card">
              <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Closed positions</h2></div>
              <div className="divide-y divide-[var(--surface-sunken)] max-h-64 overflow-y-auto">
                {positions.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-4 py-2">
                    <div>
                      <div className="text-[12px]">{dateLabel(p.positionDate)} · {aName.get(p.accountId)}</div>
                      <div className="text-[11px] text-[var(--muted)]">expected {fmtPaisa(p.expectedPaisa)}</div>
                    </div>
                    <span className={`text-[12px] font-semibold ${p.differencePaisa !== 0 ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
                      {p.differencePaisa === 0 ? "matched" : fmtPaisa(p.differencePaisa)}
                    </span>
                  </div>
                ))}
                {positions.length === 0 ? <div className="empty">Nothing closed yet</div> : null}
              </div>
            </div>

            <div className="card">
              <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Locked days</h2></div>
              <div className="divide-y divide-[var(--surface-sunken)] max-h-64 overflow-y-auto">
                {locks.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-4 py-2">
                    <span className="text-[12px]">{dateLabel(l.lockDate)}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--muted)]">{l.lockedBy}</span>
                      <form action={unlockDay}>
      <CsrfInput /><input type="hidden" name="date" value={dateInput(l.lockDate)} /><button className="btn-ghost btn-sm">Unlock</button></form>
                    </div>
                  </div>
                ))}
                {locks.length === 0 ? <div className="empty">No locked days</div> : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
