import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { clientBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { createPromise, resolvePromise } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function PromisesPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; tab?: string } }) {
  await pageUser("collections");
  const tab = searchParams.tab || "OPEN";

  const [clients, promises] = await Promise.all([
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.paymentPromise.findMany({
      where: tab === "ALL" ? {} : { status: tab },
      orderBy: [{ dueAt: "asc" }, { id: "desc" }],
      include: { events: { orderBy: { createdAt: "desc" }, take: 1 } },
    }),
  ]);
  const cName = new Map(clients.map((c) => [c.id, c.name]));
  const withBal = await Promise.all(clients.map(async (c) => ({ ...c, balance: await clientBalance(c.id) })));

  const open = promises.filter((p) => p.status === "OPEN");
  const overdue = open.filter((p) => p.dueAt < new Date());
  const totals = new Map<string, number>();
  for (const p of open) totals.set(p.status, (totals.get(p.status) ?? 0) + p.amountPaisa);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Payment promises</h1>
          <p className="text-[13px] text-[var(--muted)]">
            {open.length} open · {overdue.length} overdue · {money(open.reduce((a, b) => a + b.amountPaisa, 0))} promised
          </p>
        </div>
        <Link href="/collections/receivables" className="btn-ghost">Receivables</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="rounded-lg border border-[#f3e0bd] bg-[#fdf8ec] px-3 py-2 text-[12px] text-[var(--warning)]">
        A completed promise is not a payment. Marking a promise kept records the customer&apos;s word — the receipt
        itself is posted from Accounts and only then does the balance change.
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Open promised</div><div className="kpi-value">{money(totals.get("OPEN") ?? 0)}</div></div>
        <div className="kpi"><div className="kpi-label">Overdue promises</div><div className="kpi-value text-[var(--danger)]">{overdue.length}</div></div>
        <div className="kpi"><div className="kpi-label">Kept (recorded)</div><div className="kpi-value text-[var(--success)]">{promises.filter((p) => p.status === "KEPT").length}</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <form action={createPromise} className="card card-pad h-fit space-y-3">
      <CsrfInput />
          <h2 className="section-title">Record a promise</h2>
          <Field label="Client *">
            <select name="clientId" className="select" required defaultValue="">
              <option value="">— pick client —</option>
              {withBal.filter((c) => c.balance > 0).map((c) => (
                <option key={c.id} value={c.id}>{c.name} · owes {fmtPaisa(c.balance)}</option>
              ))}
            </select>
          </Field>
          <Field label="Amount promised (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
          <Field label="Promised for *"><input type="date" name="dueAt" className="input" defaultValue={dateInput(new Date(Date.now() + 7 * 864e5))} required /></Field>
          <Field label="Notes"><textarea name="notes" className="textarea" rows={2} placeholder="What was said, by whom" /></Field>
          <SubmitButton>Record promise</SubmitButton>
        </form>

        <div className="space-y-3">
          <div className="flex gap-1">
            {[["OPEN","Open"],["KEPT","Kept"],["BROKEN","Broken"],["CANCELLED","Cancelled"],["ALL","All"]].map(([k,l]) => (
              <Link key={k} href={`/collections/promises?tab=${k}`} className={tab===k?"btn-dark btn-sm":"btn-ghost btn-sm"}>{l}</Link>
            ))}
          </div>

          <div className="card">
            <div className="scroll-x">
              <table className="table">
                <thead><tr><th>Client</th><th className="num">Amount</th><th>Due</th><th>Status</th><th className="text-right">Action</th></tr></thead>
                <tbody>
                  {promises.map((p) => {
                    const late = p.status === "OPEN" && p.dueAt < new Date();
                    return (
                      <tr key={p.id}>
                        <td className="font-medium">
                          <Link href={`/clients/${p.clientId}`} className="hover:text-[var(--brand)]">{cName.get(p.clientId) ?? `#${p.clientId}`}</Link>
                          {p.notes ? <div className="text-[11px] text-[var(--muted)]">{p.notes}</div> : null}
                        </td>
                        <td className="num font-semibold">{fmtPaisa(p.amountPaisa)}</td>
                        <td className={`text-[12px] ${late ? "font-semibold text-[var(--danger)]" : ""}`}>
                          {dateLabel(p.dueAt)}{late ? " · overdue" : ""}
                        </td>
                        <td>
                          {p.status === "OPEN" ? (late ? <span className="badge-red">Overdue</span> : <span className="badge-amber">Open</span>) :
                           p.status === "KEPT" ? <span className="badge-green">Kept</span> :
                           p.status === "BROKEN" ? <span className="badge-red">Broken</span> :
                           <span className="badge-gray">Cancelled</span>}
                        </td>
                        <td className="text-right">
                          {p.status === "OPEN" ? (
                            <div className="flex justify-end gap-1">
                              <form action={resolvePromise}>
      <CsrfInput /><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="KEPT" /><button className="btn-ghost btn-sm">Kept</button></form>
                              <form action={resolvePromise}>
      <CsrfInput /><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="BROKEN" /><button className="btn-ghost btn-sm">Broken</button></form>
                            </div>
                          ) : <span className="text-[11px] text-[var(--muted)]">{p.resolvedAt ? dateLabel(p.resolvedAt) : ""}</span>}
                        </td>
                      </tr>
                    );
                  })}
                  {promises.length === 0 ? <tr><td colSpan={5}><div className="empty">No promises in this list</div></td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
