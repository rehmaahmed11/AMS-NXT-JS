import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { driverBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { saveDriver, saveDriverRent, payDriver } from "./actions";

export const dynamic = "force-dynamic";

export default async function DeliveryPersonsPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; edit?: string } }) {
  await pageUser("delivery_persons");
  const [drivers, accounts, rents, payments, clients] = await Promise.all([
    prisma.deliveryPerson.findMany({ orderBy: { name: "asc" } }),
    prisma.account.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.deliveryRent.findMany({ orderBy: { date: "desc" }, take: 20 }),
    prisma.deliveryPersonPayment.findMany({ orderBy: { date: "desc" }, take: 20 }),
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const withBal = await Promise.all(drivers.map(async (d) => ({ ...d, balance: await driverBalance(d.id) })));
  const nameOf = new Map(drivers.map((d) => [d.id, d.name]));
  const editing = searchParams.edit ? drivers.find((d) => d.id === Number(searchParams.edit)) : null;
  const totalOwed = withBal.reduce((a, b) => a + Math.max(0, b.balance), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Delivery People</h1>
          <p className="text-[13px] text-[var(--muted)]">{drivers.length} drivers · {money(totalOwed)} outstanding rent</p>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Drivers</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Driver</th><th className="hidden sm:table-cell">Phone</th><th className="hidden sm:table-cell">Vehicle</th><th className="num">We owe</th><th /></tr></thead>
            <tbody>
              {withBal.map((d) => (
                <tr key={d.id}>
                  <td className="font-medium">{d.name}{!d.isActive ? <span className="badge-gray ml-1.5">Suspended</span> : null}</td>
                  <td className="hidden sm:table-cell text-[#35443e]">{d.phone || "—"}</td>
                  <td className="hidden sm:table-cell font-mono text-[12px]">{d.vehicleNo || "—"}</td>
                  <td className="num font-semibold">{d.balance > 0 ? <span className="text-[var(--danger)]">{fmtPaisa(d.balance)}</span> : <span className="text-[var(--muted)]">0.00</span>}</td>
                  <td className="text-right"><a href={`/delivery-persons?edit=${d.id}`} className="btn-ghost btn-sm">Edit</a></td>
                </tr>
              ))}
              {withBal.length === 0 ? <tr><td colSpan={5}><div className="empty">No delivery people yet</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <form action={saveDriver} className="card card-pad space-y-3">
          <h2 className="section-title">{editing ? `Edit: ${editing.name}` : "Add delivery person"}</h2>
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <Field label="Name *"><input name="name" className="input" defaultValue={editing?.name} required /></Field>
          <Field label="Phone"><input name="phone" className="input" defaultValue={editing?.phone} /></Field>
          <Field label="Vehicle no."><input name="vehicleNo" className="input" defaultValue={editing?.vehicleNo} /></Field>
          <Field label="Opening payable (Rs)"><input name="openingBalance" className="input num" inputMode="decimal" defaultValue={editing ? (editing.openingBalancePaisa / 100).toFixed(2) : ""} /></Field>
          <Field label="Opening date"><input type="date" name="openingBalanceDate" className="input" defaultValue={dateInput(editing?.openingBalanceDate) || dateInput(new Date())} /></Field>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="isActive" defaultChecked={editing ? editing.isActive : true} className="h-4 w-4" /> Active</label>
          <SubmitButton>{editing ? "Save changes" : "Add driver"}</SubmitButton>
        </form>

        <form action={saveDriverRent} className="card card-pad space-y-3">
          <h2 className="section-title">Record trip rent</h2>
          <Field label="Driver *">
            <select name="deliveryPersonId" className="select" required defaultValue="">
              <option value="">— pick —</option>
              {drivers.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
          <Field label="Rent owed (Rs) *"><input name="rent" className="input num" inputMode="decimal" required /></Field>
          <Field label="Hire charged to client (Rs)"><input name="hire" className="input num" inputMode="decimal" /></Field>
          <Field label="Client">
            <select name="clientId" className="select" defaultValue=""><option value="">— none —</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Notes"><input name="notes" className="input" /></Field>
          <SubmitButton>Record rent</SubmitButton>
        </form>

        <form action={payDriver} className="card card-pad space-y-3">
          <h2 className="section-title">Pay a driver</h2>
          <Field label="Driver *">
            <select name="deliveryPersonId" className="select" required defaultValue="">
              <option value="">— pick —</option>
              {drivers.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          <Field label="Pay from *">
            <select name="accountId" className="select" required defaultValue="">
              <option value="">— pick account —</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
          <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
          <Field label="Method">
            <select name="method" className="select" defaultValue="CASH"><option>CASH</option><option>BANK</option><option>CHEQUE</option></select>
          </Field>
          <Field label="Notes"><input name="notes" className="input" /></Field>
          <SubmitButton>Pay driver</SubmitButton>
        </form>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent rent</h2></div>
          <table className="table">
            <thead><tr><th>Date</th><th>Driver</th><th className="num">Rent</th></tr></thead>
            <tbody>
              {rents.map((r) => (
                <tr key={r.id}><td className="text-[12px]">{dateLabel(r.date)}</td><td>{nameOf.get(r.deliveryPersonId)}</td><td className="num">{fmtPaisa(r.rentPaisa)}</td></tr>
              ))}
              {rents.length === 0 ? <tr><td colSpan={3}><div className="empty">No rent recorded</div></td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent payments</h2></div>
          <table className="table">
            <thead><tr><th>Date</th><th>Driver</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}><td className="text-[12px]">{dateLabel(p.date)}</td><td>{nameOf.get(p.deliveryPersonId)}</td><td className="num">{fmtPaisa(p.amountPaisa)}</td></tr>
              ))}
              {payments.length === 0 ? <tr><td colSpan={3}><div className="empty">No payments yet</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
