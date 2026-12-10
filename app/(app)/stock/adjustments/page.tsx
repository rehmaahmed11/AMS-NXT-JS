import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtMicro } from "@/lib/units";
import { fmtPaisa } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { createAdjustment } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function AdjustmentsPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("stock");
  const [materials, adjustments] = await Promise.all([
    prisma.material.findMany({ where: { isActive: true, isService: false }, orderBy: { name: "asc" } }),
    prisma.stockAdjustment.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 40 }),
  ]);
  const matName = new Map(materials.map((m) => [m.id, m.name]));
  const matUnit = new Map(materials.map((m) => [m.id, m.unit]));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Stock adjustments</h1>
          <p className="text-[13px] text-[var(--muted)]">Physical count corrections, always with a stated reason</p>
        </div>
        <Link href="/stock" className="btn-ghost">← Stock</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <form action={createAdjustment} className="card card-pad grid gap-3 sm:grid-cols-4">
      <CsrfInput />
        <Field label="Material *" className="sm:col-span-2">
          <select name="materialId" className="select" required defaultValue="">
            <option value="">— pick material —</option>
            {materials.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>)}
          </select>
        </Field>
        <Field label="Direction *">
          <select name="direction" className="select" defaultValue="IN">
            <option value="IN">Increase (found)</option>
            <option value="OUT">Decrease (short)</option>
          </select>
        </Field>
        <Field label="Quantity *"><input name="qty" className="input num" inputMode="decimal" required /></Field>
        <Field label="Unit">
          <select name="unit" className="select" defaultValue=""><option value="">material default</option><option>KG</option><option>BAGS</option><option>TONS</option><option>PCS</option></select>
        </Field>
        <Field label="Cost rate (Rs)" hint="Defaults to the material rate"><input name="rate" className="input num" inputMode="decimal" /></Field>
        <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
        <Field label="Reason *"><input name="reason" className="input" required placeholder="Count variance, damage, spillage…" /></Field>
        <Field label="Notes" className="sm:col-span-3"><input name="notes" className="input" /></Field>
        <div className="flex items-end"><SubmitButton>Post adjustment</SubmitButton></div>
      </form>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Adjustment history</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Material</th><th className="num">Qty</th><th>Reason</th><th>By</th></tr></thead>
            <tbody>
              {adjustments.map((a) => (
                <tr key={a.id}>
                  <td className="text-[12px]">{dateLabel(a.date)}</td>
                  <td className="font-medium">{matName.get(a.materialId) ?? `#${a.materialId}`}</td>
                  <td className={`num font-semibold ${a.qtyMicro < 0 ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
                    {a.qtyMicro > 0 ? "+" : ""}{fmtMicro(a.qtyMicro, a.unit || matUnit.get(a.materialId))}
                  </td>
                  <td className="text-[12px]">{a.reason}</td>
                  <td className="text-[12px] text-[var(--muted)]">{a.createdBy}</td>
                </tr>
              ))}
              {adjustments.length === 0 ? <tr><td colSpan={5}><div className="empty">No adjustments yet</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
