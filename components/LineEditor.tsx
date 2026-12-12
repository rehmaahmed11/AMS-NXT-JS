"use client";

import { useMemo, useState } from "react";
import { fmtPaisa, toPaisa, mulPaisa } from "@/lib/money";
import { toMicro, fmtMicro, numberToMicro, allocateMicro } from "@/lib/units";

export type LineRow = {
  key: string;
  materialId: string;
  serviceId?: string;
  qty: string;
  unit: string;
  rate: string;
  // optional free-text line (services / charges on a sale)
  description?: string;
  isService?: boolean;
};

export type MaterialOpt = {
  id: number;
  name: string;
  unit: string;
  ratePaisa: number;
  serviceName?: string;
  isBagConvertible: boolean;
  kgPerBag: number;
  stockUnitBalances?: { unit: string; qtyMicro: number }[];
};

let seq = 0;
export function newLine(over: Partial<LineRow> = {}): LineRow {
  seq += 1;
  return { key: `L${seq}`, materialId: "", qty: "", unit: "KG", rate: "", ...over };
}

/**
 * Shared line editor used by GRN, sales, bookings, returns and adjustments.
 * It renders the grid, keeps running totals, and mirrors the rows into a hidden
 * JSON field so the server action receives exact, already-validated numbers.
 */
export default function LineEditor({
  materials,
  initial,
  name = "lines",
  showStock = false,
  allowService = false,
  services = [],
  unitEditable = true,
  amountLabel = "Amount",
  onTotals,
}: {
  materials: MaterialOpt[];
  initial?: LineRow[];
  name?: string;
  showStock?: boolean;
  allowService?: boolean;
  services?: { id: number; name: string; ratePaisa: number }[];
  unitEditable?: boolean;
  amountLabel?: string;
  onTotals?: (t: { subtotalPaisa: number; count: number }) => void;
}) {
  const [rows, setRows] = useState<LineRow[]>(initial && initial.length ? initial : [newLine()]);

  const matById = useMemo(() => new Map(materials.map((m) => [String(m.id), m])), [materials]);

  function update(key: string, patch: Partial<LineRow>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function onMaterial(key: string, value: string) {
    const m = matById.get(value);
    if (!m) return update(key, { materialId: value });
    const isService = m.serviceName !== undefined;
    update(key, {
      materialId: value,
      serviceId: isService ? value : undefined,
      description: isService ? m.serviceName ?? "" : "",
      isService,
      unit: m.unit,
      rate: m.ratePaisa ? (m.ratePaisa / 100).toFixed(2) : "",
    });
  }

  const stockShown = (m: MaterialOpt | undefined, unit: string) => {
    if (!m) return fmtMicro(0, unit);
    if (m.stockUnitBalances?.some((stock) => stock.unit === unit))
      return fmtMicro(m.stockUnitBalances.find((stock) => stock.unit === unit)!.qtyMicro, unit);
    if (!m.isBagConvertible || !m.kgPerBag || !["KG", "BAGS"].includes(unit)) return fmtMicro(0, unit);
    const source = m.stockUnitBalances?.find((stock) => ["KG", "BAGS"].includes(stock.unit));
    if (!source) return fmtMicro(0, unit);
    const inKg = source.unit === "BAGS" ? Math.round((source.qtyMicro * m.kgPerBag) / 1) : source.qtyMicro;
    return fmtMicro(unit === "BAGS" ? Math.round(inKg / m.kgPerBag) : inKg, unit);
  };

  const totals = useMemo(() => {
    let sub = 0;
    let count = 0;
    for (const r of rows) {
      if (!r.qty && !r.rate) continue;
      const amt = mulPaisa(toPaisa(r.rate), toMicro(r.qty));
      sub += amt;
      count += 1;
    }
    return { subtotalPaisa: sub, count };
  }, [rows]);

  const payload = JSON.stringify(
    rows
      .filter((r) => r.materialId || r.description)
      .map((r) => ({
        materialId: r.materialId ? Number(r.materialId) : null,
        serviceId: r.serviceId ? Number(r.serviceId) : null,
        description: r.description || "",
        isService: !!r.isService,
        // Raw as typed — parseLines() on the server owns unit conversion.
        // (Pre-converting here multiplied qty by 1e6 and rate by 100 twice.)
        qty: r.qty,
        unit: r.unit,
        rate: r.rate,
      }))
  );

  // notify parent totals after render
  if (onTotals) queueMicrotask(() => onTotals(totals));

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={payload} />

      <div className="scroll-x">
        <table className="table">
          <thead>
            <tr>
              <th className="w-full">Item</th>
              <th className="w-24">Qty</th>
              <th className="w-24">Unit</th>
              <th className="w-28">Rate (Rs)</th>
              <th className="w-28">{amountLabel}</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const m = matById.get(r.materialId);
              const amt = mulPaisa(toPaisa(r.rate), toMicro(r.qty));
              return (
                <tr key={r.key}>
                  <td className="min-w-[176px]">
                    {allowService && r.isService && !r.serviceId ? (
                      <input
                        className="input"
                        placeholder="Service description"
                        value={r.description ?? ""}
                        onChange={(e) => update(r.key, { description: e.target.value })}
                      />
                    ) : (
                      <select
                        className="select"
                        value={r.materialId}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (allowService && v === "__service") {
                            update(r.key, { isService: true, materialId: "", serviceId: undefined, description: "" });
                          } else {
                            onMaterial(r.key, v);
                          }
                        }}
                      >
                        <option value="">— select material —</option>
                        {materials.map((mm) => (
                          <option key={`${mm.serviceName !== undefined ? "service" : "material"}-${mm.id}`} value={mm.id}>
                            {mm.serviceName !== undefined ? `Service · ${mm.serviceName}` : mm.name}
                          </option>
                        ))}
                        {allowService ? <option value="__service">✎ Free-text service line</option> : null}
                      </select>
                    )}
                    {showStock && m && !r.isService ? (
                      <div className="mt-1 text-[11px] text-[var(--muted)]">
                        In stock: {stockShown(m, r.unit)}
                        {m.isBagConvertible ? ` · ${m.kgPerBag} kg/bag` : ""}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <input
                      className="input num"
                      inputMode="decimal"
                      value={r.qty}
                      onChange={(e) => update(r.key, { qty: e.target.value })}
                      onFocus={(e) => e.currentTarget.select()}
                      placeholder="0"
                    />
                  </td>
                  <td>
                    {r.isService ? (
                      <span className="text-[12px] text-[var(--muted)]">—</span>
                    ) : (
                      <select
                        className="select"
                        value={r.unit}
                        disabled={!unitEditable || !m}
                        onChange={(e) => update(r.key, { unit: e.target.value })}
                      >
                        {m ? (
                          m.isBagConvertible ? (
                            <>
                              <option value="BAGS">Bags</option>
                              <option value="KG">KG</option>
                            </>
                          ) : (
                            <option value={m.unit}>{m.unit}</option>
                          )
                        ) : (
                          <option value={r.unit}>{r.unit}</option>
                        )}
                      </select>
                    )}
                  </td>
                  <td>
                    <input
                      className="input num"
                      inputMode="decimal"
                      value={r.rate}
                      onChange={(e) => update(r.key, { rate: e.target.value })}
                      onFocus={(e) => e.currentTarget.select()}
                      placeholder="0.00"
                    />
                  </td>
                  <td className="num font-semibold">{fmtPaisa(amt)}</td>
                  <td>
                    <button
                      type="button"
                      className="rounded p-1 text-[var(--faint)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))}
                      aria-label="Remove line"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-[var(--surface-subtle)]">
              <td colSpan={4} className="px-3 py-2 text-right text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Subtotal
              </td>
              <td className="num px-3 py-2 font-bold">{fmtPaisa(totals.subtotalPaisa)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <button
        type="button"
        className="btn-ghost btn-sm"
        onClick={() => setRows((rs) => [...rs, newLine({ unit: materials[0]?.unit ?? "KG" })])}
      >
        + Add line
      </button>
    </div>
  );
}
