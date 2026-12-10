import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { accountBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { postCashFlow, voidCashFlow, saveCashFlowCategory } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

const NON_EXTERNAL = new Set(["TRANSFER", "CASH_DIFF", "RECONCILIATION"]);

export default async function CashFlowPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; from?: string; to?: string; account?: string; kind?: string } }) {
  await pageUser("cashflow");
  const from = searchParams.from ? new Date(searchParams.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const to = searchParams.to ? new Date(new Date(searchParams.to).getTime() + 864e5 - 1) : new Date();
  const accountFilter = Number(searchParams.account || 0);
  const kindFilter = searchParams.kind || "ALL";

  const [accounts, cats, subs, parties, entries, clients, suppliers, drivers] = await Promise.all([
    prisma.account.findMany({ where: { role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.cashFlowCategory.findMany(),
    prisma.cashFlowSubcategory.findMany(),
    prisma.cashFlowParty.findMany(),
    prisma.cashFlowEntry.findMany(),
    prisma.client.findMany({ select: { id: true, name: true } }),
    prisma.supplier.findMany({ select: { id: true, name: true } }),
    prisma.deliveryPerson.findMany({ select: { id: true, name: true } }),
  ]);
  const accountIds = accounts.map((a) => a.id);
  const transactions = accountIds.length
    ? await prisma.accountTransaction.findMany({
        where: { accountId: { in: accountIds }, isVoid: false, date: { gte: from, lte: to } },
        orderBy: [{ date: "asc" }, { id: "asc" }],
      })
    : [];
  const opening = new Map<number, number>();
  for (const account of accounts) opening.set(account.id, await accountBalance(prisma as never, account.id, new Date(from.getTime() - 1)));
  const running = new Map(opening);
  const entryByTx = new Map(entries.filter((e) => e.txId).map((e) => [e.txId, e]));
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const catDir = new Map(cats.map((c) => [c.id, c.direction]));
  const subName = new Map(subs.map((c) => [c.id, c.name]));
  const partyName = new Map(parties.map((p) => [p.id, p.name]));
  const accName = new Map(accounts.map((a) => [a.id, a.name]));
  const cName = new Map(clients.map((c) => [c.id, c.name]));
  const sName = new Map(suppliers.map((s) => [s.id, s.name]));
  const dName = new Map(drivers.map((d) => [d.id, d.name]));

  const rows = transactions.map((tx) => {
    const balance = (running.get(tx.accountId) ?? 0) + (tx.direction === "IN" ? tx.amountPaisa : -tx.amountPaisa);
    running.set(tx.accountId, balance);
    const entry = entryByTx.get(tx.id);
    const kind = tx.sourceType === "TRANSFER" ? "TRANSFER"
      : ["CASH_DIFF", "RECONCILIATION"].includes(tx.sourceType) ? "RECONCILIATION"
      : tx.sourceType || "MANUAL";
    const party = tx.partyType === "CLIENT" ? cName.get(tx.partyId ?? 0)
      : tx.partyType === "SUPPLIER" ? sName.get(tx.partyId ?? 0)
      : tx.partyType === "DRIVER" ? dName.get(tx.partyId ?? 0)
      : entry?.partyId ? partyName.get(entry.partyId)
      : tx.notes || tx.reference || "";
    const category = entry?.categoryId ? catName.get(entry.categoryId) : undefined;
    const detail = [party, category, entry?.subcategoryId ? subName.get(entry.subcategoryId) : undefined, tx.notes]
      .filter((value, index, all) => value && all.indexOf(value) === index).join(" · ");
    return { tx, entry, kind, balance, detail };
  });
  const kinds = [...new Set(rows.map((r) => r.kind))].sort();
  const filtered = rows.filter((row) => (!accountFilter || row.tx.accountId === accountFilter) && (kindFilter === "ALL" || row.kind === kindFilter));
  const external = rows.filter((row) => !NON_EXTERNAL.has(row.kind));
  const totalIn = external.reduce((sum, row) => sum + (row.tx.direction === "IN" ? row.tx.amountPaisa : 0), 0);
  const totalOut = external.reduce((sum, row) => sum + (row.tx.direction === "OUT" ? row.tx.amountPaisa : 0), 0);

  const byCat = new Map<number, number>();
  for (const row of rows) {
    const entry = row.entry;
    if (!entry?.categoryId || NON_EXTERNAL.has(row.kind)) continue;
    byCat.set(entry.categoryId, (byCat.get(entry.categoryId) ?? 0) + entry.amountPaisa);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Cash flow</h1>
          <p className="text-[13px] text-[var(--muted)]">Every cash/bank posting, derived from the account ledger</p>
        </div>
        <div className="flex gap-2">
          <Link href="/accounts" className="btn-ghost">← Accounts</Link>
          <Link href="/accounts/daily-close" className="btn-ghost">Daily close</Link>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <form action="/accounts/cashflow" className="card card-pad flex flex-wrap items-end gap-2">
        <div><label className="label">From</label><input type="date" name="from" defaultValue={dateInput(from)} className="input w-40" /></div>
        <div><label className="label">To</label><input type="date" name="to" defaultValue={dateInput(to)} className="input w-40" /></div>
        <div><label className="label">Account</label><select name="account" defaultValue={accountFilter || ""} className="select w-44"><option value="">All operating accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <div><label className="label">Kind</label><select name="kind" defaultValue={kindFilter} className="select w-40"><option value="ALL">All kinds</option>{kinds.map((kind) => <option key={kind} value={kind}>{kind.replaceAll("_", " ")}</option>)}</select></div>
        <button className="btn-ghost">Apply</button>
        <Link href="/accounts/cashflow" className="btn-ghost">Clear</Link>
      </form>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">External money in</div><div className="kpi-value text-[var(--success)]">{money(totalIn)}</div><div className="kpi-sub">Transfers and corrections excluded</div></div>
        <div className="kpi"><div className="kpi-label">External money out</div><div className="kpi-value text-[var(--danger)]">{money(totalOut)}</div><div className="kpi-sub">Transfers and corrections excluded</div></div>
        <div className="kpi"><div className="kpi-label">Net external</div><div className="kpi-value">{money(totalIn - totalOut)}</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <form action={postCashFlow} className="card card-pad space-y-3">
      <CsrfInput />
            <h2 className="section-title">Post an entry</h2>
            <Field label="Category *">
              <select name="categoryId" className="select" required defaultValue="">
                <option value="">— pick category —</option>
                {cats.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.direction})</option>)}
              </select>
            </Field>
            <Field label="Subcategory">
              <select name="subcategoryId" className="select" defaultValue="">
                <option value="">— none —</option>
                {subs.filter((s) => s.isActive).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Paid from / into *">
              <select name="accountId" className="select" required defaultValue="">
                <option value="">— pick account —</option>
                {accounts.filter((a) => a.isActive).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
              <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
            </div>
            <Field label="Paid to / purpose"><input name="description" className="input" placeholder="Vendor / purpose" /></Field>
            <Field label="Party (optional)">
              <select name="partyId" className="select" defaultValue="">
                <option value="">— none —</option>
                {parties.filter((p) => p.isActive).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <SubmitButton>Post entry</SubmitButton>
          </form>

          <form action={saveCashFlowCategory} className="card card-pad space-y-3">
      <CsrfInput />
            <h2 className="section-title">Add a category</h2>
            <Field label="Name *"><input name="name" className="input" required /></Field>
            <Field label="Direction"><select name="direction" className="select" defaultValue="OUT"><option value="OUT">OUT (expense)</option><option value="IN">IN (income)</option></select></Field>
            <SubmitButton>Add category</SubmitButton>
          </form>
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">By category</h2></div>
            <div className="divide-y divide-[var(--surface-sunken)]">
              {[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([cid, amt]) => (
                <div key={cid} className="flex items-center justify-between px-4 py-2">
                  <span className="text-[13px]">{catName.get(cid) ?? "Uncategorised"} <span className="text-[11px] text-[var(--muted)]">{catDir.get(cid)}</span></span>
                  <span className="text-[13px] font-semibold tabular-nums">{fmtPaisa(amt)}</span>
                </div>
              ))}
              {byCat.size === 0 ? <div className="empty">Nothing posted yet</div> : null}
            </div>
          </div>

          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Ledger-derived entries</h2></div>
            <div className="scroll-x">
              <table className="table">
                <thead><tr><th>Date</th><th>Kind</th><th>Detail</th><th>Account</th><th className="num">In</th><th className="num">Out</th><th className="num">Balance</th><th /></tr></thead>
                <tbody>
                  {filtered.map(({ tx, entry, kind, balance, detail }) => (
                    <tr key={tx.id}>
                      <td className="whitespace-nowrap text-[12px]">{dateLabel(tx.date)}</td>
                      <td><span className="badge-gray">{kind.replaceAll("_", " ")}</span></td>
                      <td className="max-w-[240px] truncate text-[12px]">{detail || tx.reference || "—"}</td>
                      <td className="text-[12px]">{accName.get(tx.accountId)}</td>
                      <td className="num text-[var(--success)]">{tx.direction === "IN" ? fmtPaisa(tx.amountPaisa) : ""}</td>
                      <td className="num text-[var(--danger)]">{tx.direction === "OUT" ? fmtPaisa(tx.amountPaisa) : ""}</td>
                      <td className="num font-semibold">{fmtPaisa(balance)}</td>
                      <td className="text-right">{entry && !entry.isVoid && tx.sourceType === "CASHFLOW" ? (
                        <form action={voidCashFlow}>
      <CsrfInput /><input type="hidden" name="id" value={entry.id} /><button className="btn-ghost btn-sm">Void</button></form>
                      ) : null}</td>
                    </tr>
                  ))}
                  {filtered.length === 0 ? <tr><td colSpan={8}><div className="empty">No money movements in this period</div></td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
