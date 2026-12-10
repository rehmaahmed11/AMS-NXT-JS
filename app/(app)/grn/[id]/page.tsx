import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa, money } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";
import { voidGrn } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function GrnDetail({
  params, searchParams,
}: { params: { id: string }; searchParams: { ok?: string; error?: string } }) {
  await pageUser("grn");
  const id = Number(params.id);
  const grn = await prisma.grn.findUnique({
    where: { id },
    include: { items: true, charges: true },
  });
  if (!grn) notFound();

  const supplier = await prisma.supplier.findUnique({ where: { id: grn.supplierId } });
  const mats = await prisma.material.findMany({ select: { id: true, name: true, unit: true } });
  const matName = new Map(mats.map((m) => [m.id, m.name]));
  const pays = await prisma.supplierPayment.findMany({ where: { grnId: id, isVoid: false } });
  const paid = pays.reduce((a, b) => a + b.amountPaisa, 0);
  const layers = await prisma.grnAllocation.findMany({ where: { grnId: id } });
  const issued = layers.reduce((a, b) => a + (b.qtyInMicro - b.qtyRemainingMicro), 0);
  const canVoid = !grn.isVoid && issued === 0;

  return (
    <div className="space-y-4">
      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/grn" className="text-[12px] text-[var(--muted)] hover:text-[var(--brand)]">GRNs</Link>
            <span className="text-[#c9c5bc]">/</span>
            <h1 className="font-mono text-lg font-bold tracking-tight">{grn.grnNo}</h1>
            {grn.isVoid ? <span className="badge-red">Void</span> : <span className="badge-green">Live</span>}
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--muted)]">
            {dateLabel(grn.date)} · {supplier?.name ?? "—"}
            {grn.invoiceNo ? ` · invoice ${grn.invoiceNo}` : ""}
            {grn.vehicleNo ? ` · ${grn.vehicleNo}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/grn/payables?supplier=${grn.supplierId}`} className="btn-ghost btn-sm">Pay supplier</Link>
          {canVoid ? (
            <form action={voidGrn}>
      <CsrfInput />
              <input type="hidden" name="id" value={id} />
              <button className="btn-danger btn-sm" formNoValidate>Void GRN</button>
            </form>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="kpi"><div className="kpi-label">Goods value</div><div className="kpi-value">{money(grn.subtotalPaisa)}</div></div>
        <div className="kpi"><div className="kpi-label">Capitalised landed</div><div className="kpi-value">{money(grn.landedPaisa)}</div><div className="kpi-sub">In stock cost</div></div>
        <div className="kpi"><div className="kpi-label">Expensed</div><div className="kpi-value text-[var(--danger)]">{money(grn.expensePaisa)}</div><div className="kpi-sub">Straight to P&amp;L</div></div>
        <div className="kpi"><div className="kpi-label">Paid so far</div><div className="kpi-value text-[var(--success)]">{money(paid)}</div><div className="kpi-sub">{fmtPaisa(grn.totalPaisa - paid)} still owed to supplier</div></div>
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Received lines</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr><th>Material</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th><th className="num">Landed unit cost</th><th className="num">Still in stock</th></tr>
            </thead>
            <tbody>
              {grn.items.map((it) => {
                const layer = layers.find((l) => l.grnItemId === it.id);
                return (
                  <tr key={it.id}>
                    <td className="font-medium">{matName.get(it.materialId) ?? `#${it.materialId}`}</td>
                    <td className="num">{fmtMicro(it.qtyMicro, it.unit)}</td>
                    <td className="num">{fmtPaisa(it.ratePaisa)}</td>
                    <td className="num">{fmtPaisa(it.amountPaisa)}</td>
                    <td className="num font-semibold text-[var(--brand)]">{fmtPaisa(it.landedUnitPaisa)}</td>
                    <td className="num text-[var(--muted)]">{layer ? fmtMicro(layer.qtyRemainingMicro, it.unit) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-[var(--surface-subtle)] font-bold">
                <td colSpan={3} className="px-3 py-2 text-right text-[12px] uppercase tracking-wider text-[var(--muted)]">Goods subtotal</td>
                <td className="num px-3 py-2">{fmtPaisa(grn.subtotalPaisa)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Charges on this receipt</h2></div>
          <table className="table">
            <thead><tr><th>Charge</th><th>Treatment</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {grn.charges.map((c) => (
                <tr key={c.id}>
                  <td>{c.label}</td>
                  <td>{c.kind === "LANDED"
                    ? <span className="badge-brick">Capitalised</span>
                    : <span className="badge-amber">Expensed</span>}</td>
                  <td className="num">{fmtPaisa(c.amountPaisa)}</td>
                </tr>
              ))}
              {grn.charges.length === 0 ? <tr><td colSpan={3}><div className="empty">No extra charges</div></td></tr> : null}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Payments against this GRN</h2></div>
          <table className="table">
            <thead><tr><th>Date</th><th>Method</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {pays.map((p) => (
                <tr key={p.id}><td className="text-[12px]">{dateLabel(p.date)}</td><td><span className="badge-gray">{p.method}</span></td><td className="num">{fmtPaisa(p.amountPaisa)}</td></tr>
              ))}
              {pays.length === 0 ? <tr><td colSpan={3}><div className="empty">Nothing paid yet — this is normal; GRN does not pay</div></td></tr> : null}
            </tbody>
          </table>
          {grn.notes ? <div className="border-t border-[var(--surface-sunken)] px-4 py-2 text-[12px] text-[var(--muted)]">{grn.notes}</div> : null}
        </div>
      </div>
    </div>
  );
}
