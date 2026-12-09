import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtMicro } from "@/lib/units";
import { fmtPaisa, money } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

export default async function StockPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("stock");

  const [materials, moves, layers, adjCount] = await Promise.all([
    prisma.material.findMany({ orderBy: { name: "asc" } }),
    prisma.stockMovement.findMany({ orderBy: [{ date: "desc" }] }),
    prisma.grnAllocation.findMany({ where: { qtyRemainingMicro: { gt: 0 } }, orderBy: { createdAt: "asc" } }),
    prisma.stockAdjustment.count(),
  ]);

  // one line per material+unit: units are never summed together
  const groups = new Map<string, { materialId: number; unit: string; qtyMicro: number; valuePaisa: number; lastMove?: Date }>();
  for (const m of moves) {
    const k = `${m.materialId}:${m.unit}`;
    const g = groups.get(k) ?? { materialId: m.materialId, unit: m.unit, qtyMicro: 0, valuePaisa: 0 };
    g.qtyMicro += m.qtyMicro;
    g.valuePaisa += m.costPaisa * Math.sign(m.qtyMicro);
    if (!g.lastMove || m.date > g.lastMove) g.lastMove = m.date;
    groups.set(k, g);
  }

  const matById = new Map(materials.map((m) => [m.id, m]));
  const rows = [...groups.values()]
    .filter((g) => Math.abs(g.qtyMicro) > 0)
    .map((g) => {
      const m = matById.get(g.materialId);
      // remaining FIFO layers for this material give the true carrying value
      const matLayers = layers.filter((l) => l.materialId === g.materialId);
      return { ...g, material: m, layers: matLayers };
    })
    .sort((a, b) => (a.material?.name ?? "").localeCompare(b.material?.name ?? ""));

  const totalLayers = layers.reduce((a, l) => a + l.qtyRemainingMicro, 0);
  const negativeRows = rows.filter((r) => r.qtyMicro < 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Stock summary</h1>
          <p className="text-[13px] text-[var(--muted)]">
            {rows.length} material-unit positions · every unit is its own dimension
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/stock/movements" className="btn-ghost">Movement ledger</Link>
          <Link href="/stock/adjustments" className="btn-ghost">Adjustments</Link>
          <Link href="/stock/conversion" className="btn-ghost">Cement conversion</Link>
        </div>
      </div>

      {negativeRows.length ? (
        <div className="error-box">
          {negativeRows.length} position{negativeRows.length === 1 ? "" : "s"} below zero. Negative stock means sales were posted
          without enough stock — receive the goods or post an adjustment with a reason.
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Open layers</div><div className="kpi-value">{layers.length}</div><div className="kpi-sub">FIFO cost layers in stock</div></div>
        <div className="kpi"><div className="kpi-label">Adjustments logged</div><div className="kpi-value">{adjCount}</div></div>
        <div className="kpi"><div className="kpi-label">Movements recorded</div><div className="kpi-value">{moves.length}</div></div>
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">On hand by unit</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr>
                <th>Material</th><th>Unit</th>
                <th className="num">On hand</th>
                <th className="hidden sm:table-cell num">Layers</th>
                <th className="hidden md:table-cell">Last movement</th>
                <th className="num">Min stock</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const below = r.material && r.material.minStockMicro > 0 && r.qtyMicro <= r.material.minStockMicro;
                return (
                  <tr key={`${r.materialId}:${r.unit}`}>
                    <td>
                      <span className="font-medium">{r.material?.name ?? `#${r.materialId}`}</span>
                      {r.material?.isBagConvertible ? <span className="badge-blue ml-1.5">{r.material.kgPerBag} kg/bag</span> : null}
                      {below ? <span className="badge-red ml-1.5">Low</span> : null}
                    </td>
                    <td><span className="badge-gray">{r.unit}</span></td>
                    <td className={`num font-semibold ${r.qtyMicro < 0 ? "text-[var(--danger)]" : ""}`}>
                      {fmtMicro(r.qtyMicro, r.unit)}
                    </td>
                    <td className="hidden sm:table-cell num text-[var(--muted)]">
                      {r.layers.map((l) => (
                        <div key={l.id} className="text-[11px]">
                          {fmtMicro(l.qtyRemainingMicro)} @ {fmtPaisa(l.unitCostPaisa)}
                        </div>
                      ))}
                      {r.layers.length === 0 ? "—" : null}
                    </td>
                    <td className="hidden md:table-cell text-[12px] text-[var(--muted)]">{r.lastMove ? dateLabel(r.lastMove) : "—"}</td>
                    <td className="num text-[12px] text-[var(--muted)]">
                      {r.material && r.material.minStockMicro > 0 ? fmtMicro(r.material.minStockMicro) : "—"}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? <tr><td colSpan={6}><div className="empty">No stock on hand. <Link href="/grn/new" className="link">Receive goods</Link></div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="section-title mb-2">How stock value is decided</h2>
        <ul className="space-y-1 text-[12px] text-[var(--muted)]">
          <li>• Every receipt creates a cost layer at <b>rate + its share of capitalised landed charges</b>.</li>
          <li>• Issues consume the oldest layer first, so profit uses real historic cost, not today&apos;s price.</li>
          <li>• Expensed GRN charges never enter these layers — they hit profit at receipt.</li>
          <li>• Services are never stock: they are billed, booked and reported, but never counted.</li>
          <li>• Bags and KG are two views of the same cement; conversion moves value without creating it.</li>
        </ul>
      </div>
    </div>
  );
}
