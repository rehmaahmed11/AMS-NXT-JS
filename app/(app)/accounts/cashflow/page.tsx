import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { accountBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { postCashFlow, voidCashFlow, saveCashFlowCategory } from "../actions";

export const dynamic = "force-dynamic";

export default async function CashFlowPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("cashflow");

  const [accounts, cats, subs, entries, parties] = await Promise.all([
    prisma.account.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.cashFlowCategory.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.cashFlowSubcategory.findMany({ orderBy: { name: "asc" } }),
    prisma.cashFlowEntry.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 60 }),
    prisma.cashFlowParty.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);
  const withBal = await Promise.all(accounts.map(async (a) => ({ ...a, balance: await accountBalance(prisma as never, a.id) })));
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const subName = new Map(subs.map((c) => [c.id, c.name]));
  const accName = new Map(accounts.map((a) => [a.id, a.name]));

  const live = entries.filter((e) => !e.isVoid);
  // group by category for the period
  const byCat = new Map<number, number>();
  for (const e of live) {
    if (!e.categoryId) continue;
    byCat.set(e.categoryId, (byCat.get(e.categoryId) ?? 0) + e.amountPaisa);
  }
  const totalOut = live.filter((e) => cats.find((c) => c.id === e.categoryId)?.direction === "OUT").reduce((a, b) => a + b.amountPaisa, 0);
  const totalIn = live.filter((e) => cats.find((c) => c.id === e.categoryId)?.direction === "IN").reduce((a, b) => a + b.amountPaisa, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Cash flow</h1>
          <p className="text-[13px] text-[var(--muted)]">Operating expenses and other income, posted once</p>
        </div>
        <div className="flex gap-2">
          <Link href="/accounts" className="btn-ghost">← Accounts</Link>
          <Link href="/accounts/daily-close" className="btn-ghost">Daily close</Link>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Expenses in view</div><div className="kpi-value text-[var(--danger)]">{money(totalOut)}</div></div>
        <div className="kpi"><div className="kpi-label">Other income in view</div><div className="kpi-value text-[var(--success)]">{money(totalIn)}</div></div>
        <div className="kpi"><div className="kpi-label">Net operating</div><div className="kpi-value">{money(totalIn - totalOut)}</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <form action={postCashFlow} className="card card-pad space-y-3">
            <h2 className="section-title">Post an entry</h2>
            <Field label="Direction *">
              <select name="direction" className="select" defaultValue="OUT">
                <option value="OUT">Payment / expense</option>
                <option value="IN">Receipt / income</option>
              </select>
            </Field>
            <Field label="Category *">
              <select name="categoryId" className="select" required defaultValue="">
                <option value="">— pick category —</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.direction})</option>)}
              </select>
            </Field>
            <Field label="Subcategory">
              <select name="subcategoryId" className="select" defaultValue="">
                <option value="">— none —</option>
                {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Paid from / into *">
              <select name="accountId" className="select" required defaultValue="">
                <option value="">— pick account —</option>
                {withBal.map((a) => <option key={a.id} value={a.id}>{a.name} · {fmtPaisa(a.balance)}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
              <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
            </div>
            <Field label="Paid to"><input name="description" className="input" placeholder="Vendor / purpose" /></Field>
            <Field label="Party (optional)">
              <select name="partyId" className="select" defaultValue="">
                <option value="">— none —</option>
                {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <SubmitButton>Post entry</SubmitButton>
          </form>

          <form action={saveCashFlowCategory} className="card card-pad space-y-3">
            <h2 className="section-title">Add a category</h2>
            <Field label="Name *"><input name="name" className="input" required /></Field>
            <Field label="Direction">
              <select name="direction" className="select" defaultValue="OUT"><option value="OUT">OUT (expense)</option><option value="IN">IN (income)</option></select>
            </Field>
            <SubmitButton>Add category</SubmitButton>
          </form>
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">By category</h2></div>
            <div className="divide-y divide-[var(--surface-sunken)]">
              {[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([cid, amt]) => (
                <div key={cid} className="flex items-center justify-between px-4 py-2">
                  <span className="text-[13px]">{catName.get(cid) ?? "Uncategorised"}</span>
                  <span className="text-[13px] font-semibold tabular-nums">{fmtPaisa(amt)}</span>
                </div>
              ))}
              {byCat.size === 0 ? <div className="empty">Nothing posted yet</div> : null}
            </div>
          </div>

          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Entries</h2></div>
            <div className="scroll-x">
              <table className="table">
                <thead><tr><th>Date</th><th>Category</th><th className="hidden sm:table-cell">Description</th><th>Account</th><th className="num">Amount</th><th /></tr></thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id} className={e.isVoid ? "opacity-40" : ""}>
                      <td className="whitespace-nowrap text-[12px]">{dateLabel(e.date)}</td>
                      <td className="text-[12px]">{e.categoryId ? catName.get(e.categoryId) : "—"}{e.subcategoryId ? ` / ${subName.get(e.subcategoryId)}` : ""}</td>
                      <td className="hidden sm:table-cell max-w-[200px] truncate text-[12px]">{e.description || "—"}</td>
                      <td className="text-[12px]">{e.accountId ? accName.get(e.accountId) : "—"}</td>
                      <td className="num font-semibold">{fmtPaisa(e.amountPaisa)}</td>
                      <td className="text-right">
                        {e.isVoid ? <span className="badge-red">Void</span> : (
                          <form action={voidCashFlow}><input type="hidden" name="id" value={e.id} /><button className="btn-ghost btn-sm">Void</button></form>
                        )}
                      </td>
                    </tr>
                  ))}
                  {entries.length === 0 ? <tr><td colSpan={6}><div className="empty">No entries</div></td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
