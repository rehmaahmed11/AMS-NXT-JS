import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { accountBalance } from "@/lib/ledger";
import { fmtPaisa } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

const NON_EXTERNAL = new Set(["TRANSFER", "CASH_DIFF", "RECONCILIATION"]);

function sourceHref(sourceType: string, sourceId: number | null) {
  if (!sourceId) return undefined;
  if (sourceType === "SALE") return `/sales/${sourceId}`;
  if (sourceType === "BOOKING" || sourceType === "BOOKING_REFUND") return `/bookings/${sourceId}`;
  if (sourceType === "RETURN_REFUND") return `/returns?open=${sourceId}`;
  if (sourceType === "SALE_VOID_REFUND") return `/sales/${sourceId}`;
  if (sourceType === "GRN_EXPENSE") return `/grn/${sourceId}`;
  if (sourceType === "SUPPLIER_PAYMENT") return "/grn/payables";
  if (sourceType === "DRIVER_PAYMENT") return "/delivery-persons";
  if (sourceType === "LOAN") return "/accounts/loans";
  if (sourceType === "CASHFLOW" || sourceType === "MANUAL") return sourceType === "CASHFLOW" ? "/accounts/cashflow" : "/accounts/payments";
  if (sourceType === "TRANSFER") return "/accounts/transfers";
  if (sourceType === "RECONCILIATION") return "/accounts";
  if (sourceType === "CASH_DIFF") return "/accounts/daily-close";
  return undefined;
}

export default async function RegisterPage({
  searchParams,
}: { searchParams: { from?: string; to?: string; kind?: string; account?: string } }) {
  await pageUser("reports");
  const from = searchParams.from ? new Date(searchParams.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const to = searchParams.to ? new Date(new Date(searchParams.to).getTime() + 864e5 - 1) : new Date();
  const kindFilter = searchParams.kind || "ALL";
  const accountFilter = Number(searchParams.account || 0);

  const [accounts, clients, suppliers, drivers, loans, cashflow] = await Promise.all([
    prisma.account.findMany({ where: { role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.client.findMany({ select: { id: true, name: true } }),
    prisma.supplier.findMany({ select: { id: true, name: true } }),
    prisma.deliveryPerson.findMany({ select: { id: true, name: true } }),
    prisma.loanParty.findMany({ select: { id: true, name: true } }),
    prisma.cashFlowEntry.findMany({ select: { txId: true, description: true } }),
  ]);
  const accountIds = accounts.map((account) => account.id);
  const transactions = accountIds.length ? await prisma.accountTransaction.findMany({
    where: { accountId: { in: accountIds }, isVoid: false, date: { gte: from, lte: to } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  }) : [];
  const opening = new Map<number, number>();
  for (const account of accounts) opening.set(account.id, await accountBalance(prisma as never, account.id, new Date(from.getTime() - 1)));
  const running = new Map(opening);
  const accName = new Map(accounts.map((row) => [row.id, row.name]));
  const cName = new Map(clients.map((row) => [row.id, row.name]));
  const sName = new Map(suppliers.map((row) => [row.id, row.name]));
  const dName = new Map(drivers.map((row) => [row.id, row.name]));
  const lName = new Map(loans.map((row) => [row.id, row.name]));
  const cashflowName = new Map(cashflow.filter((row) => row.txId).map((row) => [row.txId, row.description]));

  const rows = transactions.map((tx) => {
    const balance = (running.get(tx.accountId) ?? 0) + (tx.direction === "IN" ? tx.amountPaisa : -tx.amountPaisa);
    running.set(tx.accountId, balance);
    const party = tx.partyType === "CLIENT" ? cName.get(tx.partyId ?? 0)
      : tx.partyType === "SUPPLIER" ? sName.get(tx.partyId ?? 0)
      : tx.partyType === "DRIVER" ? dName.get(tx.partyId ?? 0)
      : tx.partyType === "LOAN" ? lName.get(tx.partyId ?? 0)
      : cashflowName.get(tx.id) || tx.notes || tx.reference || "";
    return { tx, balance, party: party || "" };
  });
  const kinds = [...new Set(rows.map((row) => row.tx.sourceType || "MANUAL"))].sort();
  const filtered = rows.filter((row) => (kindFilter === "ALL" || (row.tx.sourceType || "MANUAL") === kindFilter) && (!accountFilter || row.tx.accountId === accountFilter));
  const external = rows.filter((row) => !NON_EXTERNAL.has(row.tx.sourceType));
  const totalIn = external.reduce((sum, row) => sum + (row.tx.direction === "IN" ? row.tx.amountPaisa : 0), 0);
  const totalOut = external.reduce((sum, row) => sum + (row.tx.direction === "OUT" ? row.tx.amountPaisa : 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Unified money register</h1>
          <p className="text-[13px] text-[var(--muted)]">{dateLabel(from)} → {dateLabel(to)} · {filtered.length} cash/bank postings</p>
        </div>
        <form action="/reports/register" className="flex flex-wrap items-end gap-2">
          <div><label className="label">From</label><input type="date" name="from" defaultValue={dateInput(from)} className="input w-36" /></div>
          <div><label className="label">To</label><input type="date" name="to" defaultValue={dateInput(to)} className="input w-36" /></div>
          <div><label className="label">Account</label><select name="account" defaultValue={accountFilter || ""} className="select w-44"><option value="">All accounts</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></div>
          <div><label className="label">Kind</label><select name="kind" defaultValue={kindFilter} className="select w-40"><option value="ALL">All kinds</option>{kinds.map((kind) => <option key={kind} value={kind}>{kind.replaceAll("_", " ")}</option>)}</select></div>
          <button className="btn-ghost">Apply</button>
        </form>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">External money in</div><div className="kpi-value text-[var(--success)]">{fmtPaisa(totalIn)}</div></div>
        <div className="kpi"><div className="kpi-label">External money out</div><div className="kpi-value text-[var(--danger)]">{fmtPaisa(totalOut)}</div></div>
        <div className="kpi"><div className="kpi-label">Net external</div><div className="kpi-value">{fmtPaisa(totalIn - totalOut)}</div></div>
      </div>

      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--muted)]">
        This register contains money postings only. Sales totals, GRN obligations, return credits and booking values are not cash movements and are never added to these totals. Transfers and reconciliation corrections remain visible but are excluded from external KPIs.
      </div>

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Kind</th><th>Reference</th><th>Party / detail</th><th>Account</th><th className="num">In</th><th className="num">Out</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {filtered.map(({ tx, balance, party }) => {
                const href = sourceHref(tx.sourceType, tx.sourceId);
                const reference = tx.reference || `#${tx.id}`;
                return (
                  <tr key={tx.id}>
                    <td className="whitespace-nowrap text-[12px] text-[var(--muted)]">{dateLabel(tx.date)}</td>
                    <td><span className="badge-gray">{(tx.sourceType || "MANUAL").replaceAll("_", " ")}</span></td>
                    <td className="font-mono text-[11px]">{href ? <Link href={href} className="link">{reference}</Link> : reference}</td>
                    <td className="max-w-[220px] truncate">{party || "—"}</td>
                    <td className="text-[12px]">{accName.get(tx.accountId)}</td>
                    <td className="num text-[var(--success)]">{tx.direction === "IN" ? fmtPaisa(tx.amountPaisa) : ""}</td>
                    <td className="num text-[var(--danger)]">{tx.direction === "OUT" ? fmtPaisa(tx.amountPaisa) : ""}</td>
                    <td className="num font-semibold">{fmtPaisa(balance)}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 ? <tr><td colSpan={8}><div className="empty">Nothing in this period</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
