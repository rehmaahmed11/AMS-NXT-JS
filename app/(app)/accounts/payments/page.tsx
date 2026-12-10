import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { accountBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { manualPosting, voidPosting } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function PaymentsPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; party?: string; id?: string } }) {
  await pageUser("payments");
  const [accounts, clients, suppliers, recent] = await Promise.all([
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.accountTransaction.findMany({ where: { sourceType: "MANUAL" }, orderBy: [{ date: "desc" }, { id: "desc" }], take: 40 }),
  ]);
  const withBal = await Promise.all(accounts.map(async (a) => ({ ...a, balance: await accountBalance(prisma as never, a.id) })));
  const accName = new Map(accounts.map((a) => [a.id, a.name]));
  const cName = new Map(clients.map((c) => [c.id, c.name]));
  const sName = new Map(suppliers.map((s) => [s.id, s.name]));

  const prePartyType = searchParams.party === "client" ? "CLIENT" : searchParams.party === "supplier" ? "SUPPLIER" : "OTHER";
  const prePartyId = searchParams.id ?? "";

  const totalIn = recent.filter((r) => r.direction === "IN" && !r.isVoid).reduce((a, b) => a + b.amountPaisa, 0);
  const totalOut = recent.filter((r) => r.direction === "OUT" && !r.isVoid).reduce((a, b) => a + b.amountPaisa, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Receipts &amp; payments</h1>
          <p className="text-[13px] text-[var(--muted)]">Manual money movements not tied to a bill</p>
        </div>
        <Link href="/accounts" className="btn-ghost">← Accounts</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <form action={manualPosting} className="card card-pad h-fit space-y-3">
      <CsrfInput />
          <h2 className="section-title">Post money</h2>
          <Field label="Direction *">
            <select name="direction" className="select" defaultValue="IN">
              <option value="IN">Money in (receipt)</option>
              <option value="OUT">Money out (payment)</option>
            </select>
          </Field>
          <Field label="Account *">
            <select name="accountId" className="select" required defaultValue="">
              <option value="">— pick account —</option>
              {withBal.map((a) => <option key={a.id} value={a.id}>{a.name} · {fmtPaisa(a.balance)}</option>)}
            </select>
          </Field>
          <Field label="Party type">
            <select name="partyType" className="select" defaultValue={prePartyType}>
              <option value="OTHER">Other / no party</option>
              <option value="CLIENT">Client</option>
              <option value="SUPPLIER">Supplier</option>
              <option value="DRIVER">Delivery person</option>
            </select>
          </Field>
          <Field label="Party" hint="Required for client and supplier postings so the ledger stays right">
            <select name="partyId" className="select" defaultValue={prePartyId}>
              <option value="">— none —</option>
              <optgroup label="Clients">{clients.map((c) => <option key={`c${c.id}`} value={c.id}>{c.name}</option>)}</optgroup>
              <optgroup label="Suppliers">{suppliers.map((s) => <option key={`s${s.id}`} value={s.id}>{s.name}</option>)}</optgroup>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
            <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
          </div>
          <Field label="Reference"><input name="reference" className="input" /></Field>
          <Field label="Notes"><input name="notes" className="input" /></Field>
          <SubmitButton>Post</SubmitButton>
        </form>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="kpi"><div className="kpi-label">Recent money in</div><div className="kpi-value text-[var(--success)]">{money(totalIn)}</div></div>
            <div className="kpi"><div className="kpi-label">Recent money out</div><div className="kpi-value text-[var(--danger)]">{money(totalOut)}</div></div>
          </div>

          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent movements</h2></div>
            <div className="scroll-x">
              <table className="table">
                <thead><tr><th>Date</th><th>Account</th><th>Party / note</th><th>Source</th><th className="num">In</th><th className="num">Out</th><th /></tr></thead>
                <tbody>
                  {recent.map((t) => (
                    <tr key={t.id} className={t.isVoid ? "opacity-40" : ""}>
                      <td className="whitespace-nowrap text-[12px]">{dateLabel(t.date)}</td>
                      <td className="text-[12px]">{accName.get(t.accountId) ?? "—"}</td>
                      <td className="max-w-[180px] truncate text-[12px]">
                        {t.partyType === "CLIENT" ? cName.get(t.partyId ?? 0) : t.partyType === "SUPPLIER" ? sName.get(t.partyId ?? 0) : t.notes || t.reference || "—"}
                      </td>
                      <td><span className="badge-gray">{t.sourceType || "—"}</span></td>
                      <td className="num text-[var(--success)]">{t.direction === "IN" ? fmtPaisa(t.amountPaisa) : ""}</td>
                      <td className="num text-[var(--danger)]">{t.direction === "OUT" ? fmtPaisa(t.amountPaisa) : ""}</td>
                      <td className="text-right">
                        {t.isVoid ? <span className="badge-red">Void</span> : (
                          <form action={voidPosting}>
      <CsrfInput />
                            <input type="hidden" name="id" value={t.id} />
                            <button className="btn-ghost btn-sm">Void</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                  {recent.length === 0 ? <tr><td colSpan={7}><div className="empty">No movements</div></td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
