"use client";

import { useMemo, useState } from "react";
import { fmtPaisa, toPaisa } from "@/lib/money";
import { Field, SubmitButton } from "@/components/ui";
import LineEditor, { newLine, type MaterialOpt, type LineRow } from "@/components/LineEditor";
import { createSale, saveDraft } from "../actions";

import CsrfInput from "@/components/CsrfInput";
type Client = { id: number; name: string; phone: string; isOpenKhata: boolean };
type Account = { id: number; name: string; kind: string };
type Driver = { id: number; name: string; vehicleNo: string };
type Booking = {
  id: number;
  bookingNo: string;
  clientId: number;
  totalPaisa: number;
  advancePaisa: number;
  deliveredPaisa: number;
  items: { materialId: number; qtyMicro: number; unit: string; ratePaisa: number; allocatedMicro: number }[];
};

const CATEGORIES = [
  { key: "CASH", label: "Cash sale", hint: "Paid in full now" },
  { key: "CREDIT", label: "Credit customer", hint: "Whole bill on account" },
  { key: "OPEN_KHATA", label: "Open khata", hint: "Informal account, name only" },
  { key: "BOOKING", label: "Booking delivery", hint: "Draws down a booking" },
  { key: "MIXED", label: "Mixed", hint: "Part cash, part credit" },
];

export default function SaleForm({
  clients, accounts, drivers, bookings, materials, services, today,
  defaultClientId, defaultBookingId, preselected,
  defaultCategory, defaultDate, defaultDiscount, defaultFreight, defaultPaid, defaultNotes,
  draftId, draftKey,
}: {
  clients: Client[];
  accounts: Account[];
  drivers: Driver[];
  bookings: Booking[];
  materials: MaterialOpt[];
  services: { id: number; name: string; ratePaisa: number }[];
  today: string;
  settings: { address: string; phone: string; allowNegative: boolean };
  defaultClientId: string;
  defaultBookingId: string;
  defaultCategory?: string;
  defaultDate?: string;
  defaultDiscount?: string;
  defaultFreight?: string;
  defaultPaid?: string;
  defaultNotes?: string;
  draftId?: number;
  draftKey: string;
  preselected: { materialId: string; qty: string; unit: string; rate: string; description?: string; serviceId?: string; isService?: boolean }[];
}) {
  const [category, setCategory] = useState<string>(defaultCategory || (defaultBookingId ? "BOOKING" : "CASH"));
  const [categoryEdited, setCategoryEdited] = useState(!defaultBookingId || !!defaultCategory);
  const [clientId, setClientId] = useState(defaultClientId);
  const [bookingId, setBookingId] = useState(defaultBookingId);
  const [subtotal, setSubtotal] = useState(0);
  const [discount, setDiscount] = useState(defaultDiscount || "");
  const [freight, setFreight] = useState(defaultFreight || "");
  const [paid, setPaid] = useState(defaultPaid || "");
  const [keySeed, setKeySeed] = useState(0);

  const initialLines: LineRow[] | undefined = preselected.length
    ? preselected.map((p, i) => ({ key: `P${i}`, ...p }))
    : undefined;

  const total = subtotal - Math.min(toPaisa(discount), subtotal) + toPaisa(freight);
  const booking = bookings.find((b) => String(b.id) === bookingId);
  const bookingRemaining = booking ? Math.max(0, booking.totalPaisa - booking.deliveredPaisa) : 0;
  const advanceApplied = category === "BOOKING" && booking
    ? Math.min(total, bookingRemaining, Math.max(0, booking.advancePaisa - booking.deliveredPaisa))
    : 0;
  const cashNow = category === "CASH"
    ? (paid === "" ? total : Math.min(toPaisa(paid), total))
    : category === "CREDIT"
    ? 0
    : Math.min(toPaisa(paid), Math.max(0, total - advanceApplied));
  const effectivePaid = cashNow + advanceApplied;
  const due = Math.max(0, total - effectivePaid);

  const selectedClient = useMemo(() => clients.find((c) => String(c.id) === clientId), [clients, clientId]);
  const availableBookings = useMemo(
    () => bookings.filter((b) => !clientId || String(b.clientId) === clientId),
    [bookings, clientId]
  );

  return (
    <form action={createSale} className="space-y-4" onSubmit={(event) => {
      if (!(event.nativeEvent as SubmitEvent).submitter?.matches('[name="intent"][value="draft"]')) return;
      for (const input of Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>("input"))) input.setCustomValidity("");
    }}>
      <CsrfInput />
      <input type="hidden" name="draftKey" value={draftKey} />
      {draftId ? <input type="hidden" name="draftId" value={draftId} /> : null}
      {/* category picker */}
      <div className="card card-pad">
        <h2 className="section-title mb-2">Sale type</h2>
        <div className="grid gap-2 sm:grid-cols-5">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => {
                setCategory(c.key);
                setCategoryEdited(true);
                if (c.key !== "BOOKING") setBookingId("");
              }}
              className={`rounded-lg border p-2.5 text-left transition ${
                category === c.key
                  ? "border-[var(--brand)] bg-[#fdf3ef] ring-2 ring-[var(--brand)]/15"
                  : "border-[var(--line)] bg-white hover:bg-[var(--surface-subtle)]"
              }`}
            >
              <div className="text-[12px] font-bold">{c.label}</div>
              <div className="text-[10px] leading-tight text-[var(--muted)]">{c.hint}</div>
            </button>
          ))}
        </div>
        <input type="hidden" name="category" value={category} />
      </div>

      <div className="card card-pad grid gap-4 sm:grid-cols-4">
        <Field label={category === "CREDIT" || category === "BOOKING" ? "Client *" : "Registered client"}>
          <select
            name="clientId"
            className="select"
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value);
              setBookingId("");
            }}
          >
            <option value="">— walk-in / open khata —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.isOpenKhata ? "(khata)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label={clientId ? "Client name" : "Client name *"}>
          <input
            name="clientName"
            className="input"
            defaultValue={selectedClient?.name ?? ""}
            key={selectedClient?.id ?? "none"}
            placeholder="Name on the bill"
            readOnly={!!clientId}
          />
        </Field>
        <Field label="Phone">
          <input name="clientPhone" className="input" defaultValue={selectedClient?.phone ?? ""} key={`p${selectedClient?.id ?? "none"}`} />
        </Field>
        <Field label="Date *">
          <input type="date" name="date" className="input" defaultValue={defaultDate || today} required />
        </Field>

        {category === "BOOKING" ? (
          <>
            <Field label="Booking *">
              <select name="bookingId" className="select" required value={bookingId} onChange={(e) => setBookingId(e.target.value)}>
                <option value="">— pick booking —</option>
                {availableBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bookingNo} · {(b.totalPaisa / 100).toLocaleString()}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-3 flex items-end">
              {booking ? (
                <div className="rounded-lg bg-[var(--surface-subtle)] px-3 py-2 text-[12px] text-[var(--muted)]">
                  Advance available <b>{fmtPaisa(Math.min(bookingRemaining, Math.max(0, booking.advancePaisa - booking.deliveredPaisa)))}</b> · already delivered{" "}
                  <b>{fmtPaisa(booking.deliveredPaisa)}</b> · still to deliver{" "}
                  <b>{fmtPaisa(bookingRemaining)}</b>
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        <Field label="Delivery person">
          <select name="deliveryPersonId" className="select" defaultValue="">
            <option value="">— none —</option>
            {drivers.map((d) => <option key={d.id} value={d.id}>{d.name} {d.vehicleNo ? `(${d.vehicleNo})` : ""}</option>)}
          </select>
        </Field>
        <Field label="Vehicle no."><input name="vehicleNo" className="input" /></Field>
      </div>

      <div className="card card-pad space-y-4">
        <h2 className="section-title">Items</h2>
        <LineEditor
          key={keySeed}
          materials={[
            ...materials,
            ...services.map((service) => ({
              id: service.id,
              serviceName: service.name,
              name: service.name,
              unit: "SERVICE",
              ratePaisa: service.ratePaisa,
              isBagConvertible: false,
              kgPerBag: 0,
            })),
          ]}
          services={services}
          initial={initialLines}
          showStock
          allowService
          onTotals={(t) => setSubtotal(t.subtotalPaisa)}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setKeySeed((k) => k + 1)}
          >
            Reset lines
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card card-pad space-y-3">
          <h2 className="section-title">Bill adjustments</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Discount (Rs)">
              <input name="discount" className="input num" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0.00" />
            </Field>
            <Field label="Delivery charge billed (Rs)">
              <input name="freight" className="input num" inputMode="decimal" value={freight} onChange={(e) => setFreight(e.target.value)} placeholder="0.00" />
            </Field>
          </div>
          <Field label="Notes"><textarea name="notes" className="textarea" rows={2} defaultValue={defaultNotes} /></Field>
        </div>

        <div className="card card-pad space-y-3">
          <h2 className="section-title">Payment</h2>
          {category === "CASH" ? (
            <p className="rounded-lg bg-[var(--success-soft)] px-3 py-2 text-[12px] text-[var(--success)]">
              Cash sale — the full total is received now.
            </p>
          ) : category === "CREDIT" ? (
            <p className="rounded-lg bg-[var(--warning-soft)] px-3 py-2 text-[12px] text-[var(--warning)]">
              Credit sale — the whole bill goes on the client&apos;s account.
            </p>
          ) : category === "BOOKING" ? (
            <>
              <p className="rounded-lg bg-[var(--brand-soft)] px-3 py-2 text-[12px] text-[var(--brand)]">
                {fmtPaisa(advanceApplied)} of the existing advance will settle this bill. No cash is received for that portion.
              </p>
              <Field label="Additional cash now (Rs)" hint="Leave blank to put only the remaining balance on account">
                <input name="paidNow" className="input num" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={String(Math.max(0, total - advanceApplied) / 100)} />
              </Field>
            </>
          ) : (
            <Field label="Paid now (Rs)" hint="Leave blank to put the whole bill on account">
              <input name="paidNow" className="input num" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={String(total / 100)} />
            </Field>
          )}
          {category === "CASH" || category === "CREDIT" ? <input type="hidden" name="paidNow" value={category === "CASH" ? String(total / 100) : "0"} /> : null}
          <Field label="Receiving account">
            <select name="accountId" className="select" defaultValue="">
              <option value="">— pick if money is received —</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
            </select>
          </Field>
        </div>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex flex-wrap gap-6">
          <div><div className="kpi-label">Subtotal</div><div className="text-lg font-bold tabular-nums">{fmtPaisa(subtotal)}</div></div>
          <div><div className="kpi-label">Bill total</div><div className="text-lg font-bold tabular-nums">{fmtPaisa(total)}</div></div>
          <div><div className="kpi-label">Settled now</div><div className="text-lg font-bold tabular-nums text-[var(--success)]">{fmtPaisa(effectivePaid)}</div><div className="text-[10px] text-[var(--muted)]">{fmtPaisa(cashNow)} new cash{advanceApplied ? ` + ${fmtPaisa(advanceApplied)} advance` : ""}</div></div>
          <div><div className="kpi-label">On account</div><div className="text-lg font-bold tabular-nums text-[var(--danger)]">{fmtPaisa(due)}</div></div>
        </div>
        <div className="flex gap-2">
          <a href="/sales" className="btn-ghost">Cancel</a>
          <button type="submit" name="intent" value="draft" formAction={saveDraft} formNoValidate className="btn-ghost">Save draft</button>
          <SubmitButton pendingText="Posting…">Post sale</SubmitButton>
        </div>
      </div>
    </form>
  );
}
