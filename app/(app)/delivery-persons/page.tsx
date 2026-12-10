import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { driverBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { saveDriver, saveDriverRent, payDriver, voidDriverRent, voidDriverPayment, waiveDriver, voidDriverWaive } from "./actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function DeliveryPersonsPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; edit?: string; payment?: string } }) {
  await pageUser("delivery_persons");
  const [drivers, accounts, rents, payments, waivers, clients] = await Promise.all([
    prisma.deliveryPerson.findMany({ orderBy: { name: "asc" } }),
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.deliveryRent.findMany({ orderBy: { date: "desc" }, take: 20 }),
    prisma.deliveryPersonPayment.findMany({ orderBy: { date: "desc" }, take: 20, include: { allocations: true } }),
    prisma.driverWaiveOff.findMany({ orderBy: { date: "desc" }, take: 20, include: { allocations: true } }),
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const withBal = await Promise.all(drivers.map(async (d) => ({ ...d, balance: await driverBalance(d.id) })));
  const nameOf = new Map(drivers.map((d) => [d.id, d.name]));
  const editing = searchParams.edit ? drivers.find((d) => d.id === Number(searchParams.edit)) : null;
  const editingPayment = searchParams.payment ? payments.find((payment) => payment.id === Number(searchParams.payment) && !payment.isVoid) : null;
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

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <form action={saveDriver} className="card card-pad space-y-3">
      <CsrfInput />
          <h2 className="section-title">{editing ? `Edit: ${editing.name}` : "Add delivery person"}</h2>
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <Field label="Name *"><input name="name" className="input" defaultValue={editing?.name} required /></Field>
          <Field label="Phone"><input name="phone" className="input" defaultValue={editing?.phone} /></Field>
          <Field label="Vehicle no."><input name="vehicleNo" className="input" defaultValue={editing?.vehicleNo} /></Field>
          <Field label="Opening payable (Rs)"><input name="openingBalance" className="input num" inputMode="decimal" defaultValue={editing ? (editing.openingBalancePaisa / 100).toFixed(2) : ""} /></Field>
          <Field label="Opening date"><input type="date" name="openingBalanceDate" className="input" defaultValue={dateInput(editing?.openingBalanceDate) || dateInput(new Date())} /></Field>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="isActive" defaultChecked={editing ? editing.isActive : true} className="h-4 w-4" /> Active</label>
          <SubmitButton>{editing ? "Save changes" : "Add driver"}</SubmitButton>
          {editing ? <a href="/delivery-persons" className="btn-ghost btn-sm w-full">Cancel edit</a> : null}
        </form>

        <form action={saveDriverRent} className="card card-pad space-y-3">
      <CsrfInput />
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
      <CsrfInput />
          <h2 className="section-title">{editingPayment ? `Revise payment #${editingPayment.id}` : "Pay a driver"}</h2>
          {editingPayment ? <input type="hidden" name="id" value={editingPayment.id} /> : null}
          <Field label="Driver *">
            <select name="deliveryPersonId" className="select" required defaultValue={editingPayment?.deliveryPersonId || ""}>
              <option value="">— pick —</option>
              {drivers.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          <Field label="Pay from *">
            <select name="accountId" className="select" required defaultValue={editingPayment?.accountId || ""}>
              <option value="">— pick account —</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" name="date" className="input" defaultValue={editingPayment ? dateInput(editingPayment.date) : dateInput(new Date())} /></Field>
          <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required defaultValue={editingPayment ? (editingPayment.amountPaisa / 100).toFixed(2) : ""} /></Field>
          <Field label="Method">
            <select name="method" className="select" defaultValue={editingPayment?.method || "CASH"}><option>CASH</option><option>BANK</option><option>CHEQUE</option></select>
          </Field>
          <Field label="Notes"><input name="notes" className="input" defaultValue={editingPayment?.notes} /></Field>
          <SubmitButton>{editingPayment ? "Post revision" : "Pay driver"}</SubmitButton>
          {editingPayment ? <a href="/delivery-persons" className="btn-ghost btn-sm w-full">Cancel revision</a> : null}
          <p className="text-[11px] text-[var(--muted)]">Payments settle oldest rent first. Revising voids the old cash posting and allocations before posting the replacement.</p>
        </form>

        <form action={waiveDriver} className="card card-pad space-y-3">
      <CsrfInput />
          <h2 className="section-title">Waive driver rent</h2>
          <Field label="Driver *">
            <select name="deliveryPersonId" className="select" required defaultValue="">
              <option value="">— pick —</option>
              {drivers.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
          <Field label="Amount (Rs) *"><input name="amount" className="input num" inputMode="decimal" required /></Field>
          <Field label="Reason *"><input name="reason" className="input" required /></Field>
          <SubmitButton>Waive rent</SubmitButton>
          <p className="text-[11px] text-[var(--muted)]">No cash moves. The waived rent reduces what is owed and appears as a P&amp;L gain.</p>
        </form>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent rent</h2></div>
          <div className="scroll-x"><table className="table">
            <thead><tr><th>Date</th><th>Driver</th><th className="num">Rent</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rents.map((rent) => (
                <tr key={rent.id} className={rent.isVoid ? "opacity-50" : ""}>
                  <td className="text-[12px]">{dateLabel(rent.date)}</td><td>{nameOf.get(rent.deliveryPersonId)}</td>
                  <td className="num">{fmtPaisa(rent.rentPaisa)}</td><td>{rent.isVoid ? "Void" : "Active"}</td>
                  <td className="text-right">{!rent.isVoid ? <form action={voidDriverRent}><CsrfInput /><input type="hidden" name="id" value={rent.id} /><button className="btn-ghost btn-sm" aria-label="Void trip rent">Void</button></form> : null}</td>
                </tr>
              ))}
              {rents.length === 0 ? <tr><td colSpan={5}><div className="empty">No rent recorded</div></td></tr> : null}
            </tbody>
          </table></div>
        </div>
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent payments</h2></div>
          <div className="scroll-x"><table className="table">
            <thead><tr><th>Date</th><th>Driver</th><th className="num">Amount</th><th>Allocations</th><th /></tr></thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id} className={payment.isVoid ? "opacity-50" : ""}>
                  <td className="text-[12px]">{dateLabel(payment.date)}</td><td>{nameOf.get(payment.deliveryPersonId)}</td>
                  <td className="num">{fmtPaisa(payment.amountPaisa)}</td><td className="text-[12px] text-[var(--muted)]">{payment.isVoid ? "Void" : `${payment.allocations.length} FIFO row${payment.allocations.length === 1 ? "" : "s"}`}</td>
                  <td className="text-right">{!payment.isVoid ? <div className="flex justify-end gap-1">
                    <a href={`/delivery-persons?payment=${payment.id}`} className="btn-ghost btn-sm">Edit</a>
                    <form action={voidDriverPayment}><CsrfInput /><input type="hidden" name="id" value={payment.id} /><button className="btn-ghost btn-sm" aria-label="Void driver payment">Void</button></form>
                  </div> : null}</td>
                </tr>
              ))}
              {payments.length === 0 ? <tr><td colSpan={5}><div className="empty">No payments yet</div></td></tr> : null}
            </tbody>
          </table></div>
        </div>
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Driver waive-offs</h2></div>
          <div className="scroll-x"><table className="table">
            <thead><tr><th>Date</th><th>Driver</th><th className="num">Waived</th><th>Reason</th><th /></tr></thead>
            <tbody>
              {waivers.map((waive) => (
                <tr key={waive.id} className={waive.isVoid ? "opacity-50" : ""}>
                  <td className="text-[12px]">{dateLabel(waive.date)}</td><td>{nameOf.get(waive.deliveryPersonId)}</td>
                  <td className="num">{fmtPaisa(waive.amountPaisa)}</td><td className="max-w-[160px] truncate text-[12px] text-[var(--muted)]">{waive.reason}</td>
                  <td className="text-right">{!waive.isVoid ? <form action={voidDriverWaive}><CsrfInput /><input type="hidden" name="id" value={waive.id} /><button className="btn-ghost btn-sm" aria-label="Void driver waive-off">Void</button></form> : null}</td>
                </tr>
              ))}
              {waivers.length === 0 ? <tr><td colSpan={5}><div className="empty">No driver waive-offs</div></td></tr> : null}
            </tbody>
          </table></div>
        </div>
      </div>
    </div>
  );
}
