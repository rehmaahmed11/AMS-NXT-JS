"use client";

import { useState } from "react";
import { fmtPaisa, toPaisa } from "@/lib/money";
import { Field, SubmitButton } from "@/components/ui";
import LineEditor, { type MaterialOpt } from "@/components/LineEditor";
import { createBooking } from "../actions";

export default function BookingForm({
  clients, accounts, materials, today,
}: {
  clients: { id: number; name: string }[];
  accounts: { id: number; name: string; kind: string }[];
  materials: MaterialOpt[];
  today: string;
}) {
  const [subtotal, setSubtotal] = useState(0);
  const [discount, setDiscount] = useState("");
  const [advance, setAdvance] = useState("");
  const total = subtotal - Math.min(toPaisa(discount), subtotal);
  const adv = Math.min(toPaisa(advance), total);

  return (
    <form action={createBooking} className="space-y-4">
      <div className="card card-pad grid gap-4 sm:grid-cols-3">
        <Field label="Client *">
          <select name="clientId" className="select" required defaultValue="">
            <option value="">— select client —</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Date *"><input type="date" name="date" className="input" defaultValue={today} required /></Field>
        <Field label="Notes"><input name="notes" className="input" placeholder="Delivery expectation etc." /></Field>
      </div>

      <div className="card card-pad space-y-3">
        <h2 className="section-title">Materials to reserve</h2>
        <LineEditor materials={materials} showStock unitEditable onTotals={(t) => setSubtotal(t.subtotalPaisa)} />
      </div>

      <div className="card card-pad grid gap-4 sm:grid-cols-3">
        <Field label="Discount (Rs)">
          <input name="discount" className="input num" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Advance received (Rs)" hint="Cash now — a liability until goods are delivered">
          <input name="advance" className="input num" inputMode="decimal" value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Advance into account">
          <select name="accountId" className="select" defaultValue="">
            <option value="">— pick if advance taken —</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
          </select>
        </Field>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex gap-6">
          <div><div className="kpi-label">Booking value</div><div className="text-lg font-bold tabular-nums">{fmtPaisa(total)}</div></div>
          <div><div className="kpi-label">Advance</div><div className="text-lg font-bold tabular-nums text-[var(--brand)]">{fmtPaisa(adv)}</div></div>
          <div><div className="kpi-label">Balance on delivery</div><div className="text-lg font-bold tabular-nums">{fmtPaisa(total - adv)}</div></div>
        </div>
        <div className="flex gap-2">
          <a href="/bookings" className="btn-ghost">Cancel</a>
          <SubmitButton pendingText="Booking…">Create booking</SubmitButton>
        </div>
      </div>
    </form>
  );
}
