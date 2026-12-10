import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtMicro } from "@/lib/units";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { convertBagsToKg } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function ConversionPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("stock");

  const [cements, conversions, moves] = await Promise.all([
    prisma.material.findMany({ where: { isBagConvertible: true, isActive: true }, orderBy: { name: "asc" } }),
    prisma.cementConversion.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 30 }),
    prisma.stockMovement.findMany({ select: { materialId: true, unit: true, qtyMicro: true } }),
  ]);
  const matName = new Map(cements.map((m) => [m.id, m.name]));
  const linked = await prisma.material.findMany({ where: { id: { in: cements.map((m) => m.sourceMaterialId).filter((id): id is number => Boolean(id)) } }, select: { id: true, name: true } });
  const outputName = new Map(linked.map((m) => [m.id, m.name]));
  const onHand = new Map<string, number>();
  for (const m of moves) {
    const k = `${m.materialId}:${m.unit}`;
    onHand.set(k, (onHand.get(k) ?? 0) + m.qtyMicro);
  }
  const costIn = conversions.reduce((a, c) => a + c.costInPaisa, 0);
  const costOut = conversions.reduce((a, c) => a + c.costOutPaisa, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Cement conversion</h1>
          <p className="text-[13px] text-[var(--muted)]">
            Open a bag into loose cement. The value of the bags becomes the value of the KG — nothing is created.
          </p>
        </div>
        <Link href="/stock" className="btn-ghost">← Stock</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Conversions logged</div><div className="kpi-value">{conversions.length}</div></div>
        <div className="kpi"><div className="kpi-label">Cost moved in</div><div className="kpi-value">{money(costIn)}</div></div>
        <div className="kpi">
          <div className="kpi-label">Cost conserved</div>
          <div className={`kpi-value ${costIn === costOut ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>
            {costIn === costOut ? "Exact" : "Mismatch"}
          </div>
          <div className="kpi-sub">{fmtPaisa(costIn)} → {fmtPaisa(costOut)}</div>
        </div>
      </div>

      <form action={convertBagsToKg} className="card card-pad grid gap-3 sm:grid-cols-4">
      <CsrfInput />
        <Field label="Cement material *" className="sm:col-span-2">
          <select name="materialId" className="select" required defaultValue="">
            <option value="">— pick cement —</option>
            {cements.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {fmtMicro(onHand.get(`${m.id}:BAGS`) ?? 0, "BAGS")} in stock
              </option>
            ))}
          </select>
        </Field>
        <Field label="Bags to open *"><input name="bags" className="input num" inputMode="decimal" required /></Field>
        <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
        <Field label="Notes" className="sm:col-span-3"><input name="notes" className="input" placeholder="Reason for opening bags" /></Field>
        <div className="flex items-end"><SubmitButton>Convert</SubmitButton></div>
      </form>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Conversion history</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Material</th><th>Open cement output</th><th className="num">Bags in</th><th className="num">KG out</th><th className="num">Cost in</th><th className="num">Cost out</th><th>By</th></tr></thead>
            <tbody>
              {conversions.map((c) => (
                <tr key={c.id}>
                  <td className="text-[12px]">{dateLabel(c.date)}</td>
                  <td className="font-medium">{matName.get(c.materialId) ?? `#${c.materialId}`}</td>
                  <td className="num">{fmtMicro(c.bagsInMicro, "BAGS")}</td>
                  <td className="num">{fmtMicro(c.kgOutMicro, "KG")}</td>
                  <td className="num">{fmtPaisa(c.costInPaisa)}</td>
                  <td className="num">{fmtPaisa(c.costOutPaisa)}</td>
                  <td className="text-[12px] text-[var(--muted)]">{c.createdBy}</td>
                </tr>
              ))}
              {conversions.length === 0 ? <tr><td colSpan={8}><div className="empty">No conversions yet</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
