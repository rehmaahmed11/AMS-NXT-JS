"use client";

import { useState } from "react";
import { fmtPaisa, toPaisa, mulPaisa } from "@/lib/money";
import { toMicro } from "@/lib/units";
import { Field, SubmitButton } from "@/components/ui";
import LineEditor, { newLine, type MaterialOpt } from "@/components/LineEditor";
import { createGrn } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export default function GrnForm({
  suppliers, materials, today, defaultSupplierId,
}: {
  suppliers: { id: number; name: string; openingBalancePaisa: number }[];
  materials: MaterialOpt[];
  today: string;
  defaultSupplierId: string;
}) {
  const [lines, setLines] = useState([newLine()]);
  const [subtotal, setSubtotal] = useState(0);
  const [landed, setLanded] = useState("");
  const [expense, setExpense] = useState("");

  const landedPaisa = toPaisa(landed);
  const expensePaisa = toPaisa(expense);
  const [supplierBilled, setSupplierBilled] = useState(false);
  const total = subtotal + landedPaisa + (supplierBilled ? expensePaisa : 0);

  const unitCostHint = (() => {
    if (!subtotal || !landedPaisa) return null;
    const pctLanded = (landedPaisa / subtotal) * 100;
    return `Landed charges add ${pctLanded.toFixed(2)}% to the cost of the goods.`;
  })();

  return (
    <form action={createGrn} className="space-y-4">
      <CsrfInput />
      <div className="card card-pad grid gap-4 sm:grid-cols-4">
        <Field label="Supplier *">
          <select name="supplierId" className="select" required defaultValue={defaultSupplierId}>
            <option value="">— select supplier —</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Date *"><input type="date" name="date" className="input" defaultValue={today} required /></Field>
        <Field label="Supplier invoice no."><input name="invoiceNo" className="input" placeholder="optional" /></Field>
        <Field label="Vehicle no."><input name="vehicleNo" className="input" placeholder="optional" /></Field>
      </div>

      <div className="card card-pad space-y-4">
        <h2 className="section-title">Items received</h2>
        <LineEditor
          materials={materials}
          initial={lines}
          showStock
          unitEditable={false}
          onTotals={(t) => setSubtotal(t.subtotalPaisa)}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card card-pad space-y-3">
          <h2 className="section-title">Landed charges — enter stock cost</h2>
          <p className="text-[12px] text-[#8a6d3b]">
            Freight, loading and handling that belong to the cost of the goods. These are spread across
            the lines and capitalised into FIFO cost. They are not an expense.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Charge label"><input name="landedLabel" className="input" defaultValue="Freight" /></Field>
            <Field label="Amount (Rs)">
              <input name="landedCharge" className="input num" inputMode="decimal" value={landed}
                onChange={(e) => setLanded(e.target.value)} placeholder="0.00" />
            </Field>
          </div>
          {unitCostHint ? <div className="text-[11px] text-[var(--muted)]">{unitCostHint}</div> : null}
        </div>

        <div className="card card-pad space-y-3">
          <h2 className="section-title">Expensed charges — no stock cost</h2>
          <p className="text-[12px] text-[var(--muted)]">
            These costs hit profit once and never enter stock cost. A GRN never pays a supplier.
            Only supplier-billed charges increase the payable; pay your own bill separately in Cash flow.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Charge label"><input name="expenseLabel" className="input" defaultValue="Unloading" /></Field>
            <Field label="Amount (Rs)">
              <input name="expenseCharge" className="input num" inputMode="decimal" value={expense}
                onChange={(e) => setExpense(e.target.value)} placeholder="0.00" />
            </Field>
            <label className="col-span-2 flex items-start gap-2 text-[12px]">
              <input type="checkbox" name="expenseSupplierBilled" checked={supplierBilled} onChange={(e) => setSupplierBilled(e.target.checked)} className="mt-0.5 h-4 w-4" />
              <span><b>Billed by this supplier.</b> Include it in the GRN payable. Leave unchecked for a separate operating expense.</span>
            </label>
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <Field label="Notes"><textarea name="notes" className="textarea" rows={2} /></Field>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex flex-wrap gap-6">
          <div><div className="kpi-label">Goods</div><div className="text-lg font-bold tabular-nums">{fmtPaisa(subtotal)}</div></div>
          <div><div className="kpi-label">Capitalised</div><div className="text-lg font-bold tabular-nums">{fmtPaisa(landedPaisa)}</div></div>
          <div><div className="kpi-label">Expensed</div><div className="text-lg font-bold tabular-nums text-[var(--danger)]">{fmtPaisa(expensePaisa)}</div></div>
          <div><div className="kpi-label">Supplier credit</div><div className="text-lg font-bold tabular-nums text-[var(--brand)]">{fmtPaisa(total)}</div></div>
        </div>
        <div className="flex gap-2">
          <a href="/grn" className="btn-ghost">Cancel</a>
          <SubmitButton pendingText="Receiving…">Receive GRN</SubmitButton>
        </div>
      </div>
    </form>
  );
}
