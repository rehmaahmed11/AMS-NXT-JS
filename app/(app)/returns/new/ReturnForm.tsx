"use client";

import { useMemo, useState } from "react";
import { fmtPaisa, toPaisa } from "@/lib/money";
import { Field, SubmitButton } from "@/components/ui";
import LineEditor, { type MaterialOpt } from "@/components/LineEditor";
import { createReturn } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export default function ReturnForm({
  clients, accounts, sales, materials, services, today,
}: {
  clients: { id: number; name: string }[];
  accounts: { id: number; name: string; kind: string }[];
  sales: { id: number; billNo: string; clientId: number | null; clientName: string }[];
  materials: MaterialOpt[];
  services: { id: number; name: string; ratePaisa: number }[];
  today: string;
}) {
  const [subtotal, setSubtotal] = useState(0);
  const [refund, setRefund] = useState("");
  const catalog = useMemo(() => [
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
  ], [materials, services]);

  return (
    <form action={createReturn} className="space-y-4">
      <CsrfInput />
      <div className="card card-pad grid gap-4 sm:grid-cols-3">
        <Field label="Client">
          <select name="clientId" className="select" defaultValue="">
            <option value="">— none —</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Against original bill">
          <select name="saleId" className="select" defaultValue="">
            <option value="">— not linked —</option>
            {sales.map((s) => <option key={s.id} value={s.id}>{s.billNo} · {s.clientName}</option>)}
          </select>
        </Field>
        <Field label="Date *"><input type="date" name="date" className="input" defaultValue={today} required /></Field>
      </div>

      <div className="card card-pad space-y-3">
        <h2 className="section-title">Returned items</h2>
        <LineEditor materials={catalog} allowService onTotals={(t) => setSubtotal(t.subtotalPaisa)} />
        <p className="text-[11px] text-[var(--muted)]">Credit is calculated from the original supplied line and its discount, not the rate typed here. Select the original bill for service returns.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card card-pad space-y-3">
          <h2 className="section-title">Credit &amp; cash</h2>
          <Field label="Cash refund now (Rs)" hint="Leave at zero to issue credit only — the client's account is reduced either way">
            <input name="refund" className="input num" inputMode="decimal" value={refund} onChange={(e) => setRefund(e.target.value)} placeholder="0.00" />
          </Field>
          <Field label="Refund from account">
            <select name="accountId" className="select" defaultValue="">
              <option value="">— only needed if refunding —</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
            </select>
          </Field>
          <div className="rounded-lg bg-[var(--surface-subtle)] px-3 py-2 text-[12px] text-[var(--muted)]">
            Credit issued <b>{fmtPaisa(subtotal)}</b> · Cash out <b>{fmtPaisa(Math.min(toPaisa(refund), subtotal))}</b> ·
            Account reduction <b>{fmtPaisa(subtotal - Math.min(toPaisa(refund), subtotal))}</b>
          </div>
        </div>

        <div className="card card-pad space-y-3">
          <h2 className="section-title">Reason</h2>
          <Field label="Reason"><input name="reason" className="input" placeholder="Damaged, wrong grade, over-supply…" /></Field>
          <Field label="Notes"><textarea name="notes" className="textarea" rows={3} /></Field>
        </div>
      </div>

      <div className="card flex items-center justify-between gap-4 p-4">
        <div><div className="kpi-label">Return value</div><div className="text-lg font-bold tabular-nums">{fmtPaisa(subtotal)}</div></div>
        <div className="flex gap-2">
          <a href="/returns" className="btn-ghost">Cancel</a>
          <SubmitButton>Record return</SubmitButton>
        </div>
      </div>
    </form>
  );
}
