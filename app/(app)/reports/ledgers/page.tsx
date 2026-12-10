import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { clientBalance, supplierBalance, driverBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

export default async function LedgersPage({ searchParams }: { searchParams: { kind?: string; asOf?: string } }) {
  await pageUser("reports");
  const kind = searchParams.kind || "clients";
  const asOf = searchParams.asOf ? new Date(new Date(searchParams.asOf).getTime() + 864e5 - 1) : undefined;

  const clients = kind === "clients" ? await prisma.client.findMany({ orderBy: { name: "asc" } }) : [];
  const suppliers = kind === "suppliers" ? await prisma.supplier.findMany({ orderBy: { name: "asc" } }) : [];
  const drivers = kind === "drivers" ? await prisma.deliveryPerson.findMany({ orderBy: { name: "asc" } }) : [];

  const rows =
    kind === "clients"
      ? await Promise.all(clients.map(async (c) => ({ id: c.id, name: c.name, meta: c.phone, balance: await clientBalance(c.id, asOf), href: `/clients/${c.id}` })))
      : kind === "suppliers"
      ? await Promise.all(suppliers.map(async (s) => ({ id: s.id, name: s.name, meta: s.phone, balance: await supplierBalance(s.id, asOf), href: `/suppliers/${s.id}` })))
      : await Promise.all(drivers.map(async (d) => ({ id: d.id, name: d.name, meta: d.vehicleNo, balance: await driverBalance(d.id, asOf), href: `/delivery-persons` })));

  const owing = rows.filter((r) => r.balance > 0);
  const total = owing.reduce((a, b) => a + b.balance, 0);
  const credits = rows.filter((r) => r.balance < 0).reduce((a, b) => a - b.balance, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Party ledgers</h1>
          <p className="text-[13px] text-[var(--muted)]">
            {kind === "clients" ? `${owing.length} of ${rows.length} clients owe ${money(total)}${credits ? ` · ${money(credits)} client credits` : ""}`
              : kind === "suppliers" ? `${owing.length} of ${rows.length} suppliers payable ${money(total)}${credits ? ` · ${money(credits)} supplier advances` : ""}`
              : `${rows.length} drivers · ${money(total)} owed by us${credits ? ` · ${money(credits)} driver credits` : ""}`}
            {asOf ? ` · as of ${dateLabel(asOf)}` : ""}
          </p>
        </div>
      </div>

      <form action="/reports/ledgers" className="flex items-end gap-2">
        <input type="hidden" name="kind" value={kind} />
        <div><label className="label">As of</label><input type="date" name="asOf" defaultValue={asOf ? dateInput(asOf) : ""} className="input w-40" /></div>
        <button className="btn-ghost">Apply</button>
        {asOf ? <Link href={`/reports/ledgers?kind=${kind}`} className="btn-ghost">Current</Link> : null}
      </form>

      <div className="flex gap-1">
        {[["clients","Clients"],["suppliers","Suppliers"],["drivers","Delivery people"]].map(([k,l]) => (
          <Link key={k} href={`/reports/ledgers?kind=${k}`} className={kind===k?"btn-dark btn-sm":"btn-ghost btn-sm"}>{l}</Link>
        ))}
      </div>

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th><th className="hidden sm:table-cell">Phone / vehicle</th>
                <th className="num">{kind === "clients" ? "Receivable" : "Payable"}</th>
                <th className="hidden sm:table-cell">Position</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)).map((r) => (
                <tr key={r.id}>
                  <td className="font-medium">{r.name}</td>
                  <td className="hidden sm:table-cell text-[#35443e]">{r.meta || "—"}</td>
                  <td className={`num font-semibold ${r.balance > 0 ? "text-[var(--danger)]" : r.balance < 0 ? "text-[var(--success)]" : ""}`}>
                    {fmtPaisa(r.balance)}
                  </td>
                  <td className="hidden sm:table-cell text-[12px] text-[var(--muted)]">
                    {r.balance > 0 ? (kind === "clients" ? "Owes us" : "We owe") : r.balance < 0 ? (kind === "clients" ? "Advance held" : "Overpaid") : "Settled"}
                  </td>
                  <td className="text-right"><Link href={r.href} className="btn-ghost btn-sm">Open</Link></td>
                </tr>
              ))}
              {rows.length === 0 ? <tr><td colSpan={5}><div className="empty">Nothing to show</div></td></tr> : null}
            </tbody>
            <tfoot>
              <tr className="bg-[var(--surface-subtle)] font-bold">
                <td colSpan={2} className="px-3 py-2 text-[12px] uppercase tracking-wider text-[var(--muted)]">Total owed</td>
                <td className="num px-3 py-2">{fmtPaisa(total)}</td>
                <td colSpan={2} className="text-right text-[11px] text-[var(--muted)]">Credits / advances {fmtPaisa(credits)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
