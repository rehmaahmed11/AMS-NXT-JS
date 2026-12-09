import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa, money, pct } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

function monthBounds(from: string, to: string) {
  const f = from ? new Date(from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const t = to ? new Date(new Date(to).getTime() + 864e5 - 1) : new Date();
  return { f, t };
}

export default async function PnlPage({
  searchParams,
}: { searchParams: { from?: string; to?: string } }) {
  await pageUser("reports");
  const fromDefault = dateInput(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const toDefault = dateInput(new Date());
  const { f, t } = monthBounds(searchParams.from || fromDefault, searchParams.to || toDefault);

  const [sales, items, returns, grnExpenses, cashflow, cats, caps, unresolved] = await Promise.all([
    prisma.directSale.findMany({ where: { isVoid: false, date: { gte: f, lte: t } } }),
    prisma.directSaleItem.findMany({
      where: { sale: { isVoid: false, date: { gte: f, lte: t } } },
    }),
    prisma.materialReturn.findMany({ where: { isVoid: false, date: { gte: f, lte: t } } }),
    prisma.grn.findMany({ where: { isVoid: false, date: { gte: f, lte: t }, expensePaisa: { gt: 0 } } }),
    prisma.cashFlowEntry.findMany({ where: { isVoid: false, date: { gte: f, lte: t } } }),
    prisma.cashFlowCategory.findMany(),
    prisma.grn.aggregate({
      where: { isVoid: false, date: { gte: f, lte: t } },
      _sum: { landedPaisa: true, subtotalPaisa: true },
    }),
    prisma.stockMovement.count({ where: { kind: "SALE", costPaisa: 0, date: { gte: f, lte: t } } }),
  ]);

  const revenue = sales.reduce((a, b) => a + b.totalPaisa, 0);
  const discount = sales.reduce((a, b) => a + b.discountPaisa, 0);
  const freightBilled = sales.reduce((a, b) => a + b.freightPaisa, 0);
  const cogs = sales.reduce((a, b) => a + b.costPaisa, 0);
  const returnCredits = returns.reduce((a, b) => a + b.totalPaisa, 0);
  const returnCost = returns.reduce((a, b) => a + b.costPaisa, 0);

  const netRevenue = revenue - returnCredits;
  const netCogs = cogs - returnCost;
  const grossProfit = netRevenue - netCogs;

  // expensed-at-receipt charges
  const grnExpense = grnExpenses.reduce((a, b) => a + b.expensePaisa, 0);

  // operating expenses by cash-flow category
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const catDir = new Map(cats.map((c) => [c.id, c.direction]));
  const opex = new Map<string, number>();
  let otherIncome = 0;
  for (const e of cashflow) {
    const dir = e.categoryId ? catDir.get(e.categoryId) : "OUT";
    if (dir === "IN") otherIncome += e.amountPaisa;
    else {
      const k = e.categoryId ? catName.get(e.categoryId) ?? "Other" : "Uncategorised";
      opex.set(k, (opex.get(k) ?? 0) + e.amountPaisa);
    }
  }
  const totalOpex = [...opex.values()].reduce((a, b) => a + b, 0);
  const netProfit = grossProfit - grnExpense - totalOpex + otherIncome;

  // margin by material
  const matIds = [...new Set(items.map((i) => i.materialId))].filter(Boolean);
  const mats = await prisma.material.findMany({ where: { id: { in: matIds } }, select: { id: true, name: true, unit: true } });
  const mName = new Map(mats.map((m) => [m.id, m.name]));
  const byMat = new Map<number, { revenue: number; cost: number; qty: number; unit: string }>();
  for (const i of items) {
    const cur = byMat.get(i.materialId) ?? { revenue: 0, cost: 0, qty: 0, unit: i.unit };
    cur.revenue += i.amountPaisa;
    cur.cost += i.costPaisa;
    cur.qty += i.qtyMicro;
    byMat.set(i.materialId, cur);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Profit &amp; loss</h1>
          <p className="text-[13px] text-[var(--muted)]">{dateLabel(f)} → {dateLabel(t)}</p>
        </div>
        <form action="/reports/pnl" className="flex items-end gap-2">
          <div><label className="label">From</label><input type="date" name="from" defaultValue={dateInput(f)} className="input w-40" /></div>
          <div><label className="label">To</label><input type="date" name="to" defaultValue={dateInput(t)} className="input w-40" /></div>
          <button className="btn-ghost">Apply</button>
        </form>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="kpi"><div className="kpi-label">Net revenue</div><div className="kpi-value">{money(netRevenue)}</div></div>
        <div className="kpi"><div className="kpi-label">Cost of goods</div><div className="kpi-value">{money(netCogs)}</div><div className="kpi-sub">FIFO landed cost</div></div>
        <div className="kpi"><div className="kpi-label">Gross profit</div><div className="kpi-value text-[var(--success)]">{money(grossProfit)}</div><div className="kpi-sub">{pct(grossProfit, netRevenue)}% margin</div></div>
        <div className={`kpi`}>
          <div className="kpi-label">Net profit</div>
          <div className={`kpi-value ${netProfit >= 0 ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{money(netProfit)}</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Income statement</h2></div>
          <table className="table">
            <tbody>
              <Row label="Sales billed" value={revenue} bold />
              {discount ? <Row label="Less: discounts given" value={-discount} /> : null}
              <Row label="Less: return credits" value={-returnCredits} />
              <Row label="Net revenue" value={netRevenue} bold rule />
              <Row label="Cost of goods sold (FIFO)" value={-cogs} />
              <Row label="Less: cost of returned goods" value={returnCost} />
              <Row label="Gross profit" value={grossProfit} bold rule />
              {grnExpense ? <Row label="GRN charges expensed at receipt" value={-grnExpense} /> : null}
              {[...opex.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                <Row key={k} label={k} value={-v} />
              ))}
              {otherIncome ? <Row label="Other income" value={otherIncome} /> : null}
              <Row label="Net profit" value={netProfit} bold rule highlight />
            </tbody>
          </table>
        </div>

        <div className="space-y-4">
          <div className="card card-pad">
            <h2 className="section-title mb-2">Cost basis disclosure</h2>
            <div className="space-y-1.5 text-[12px]">
              <div className="flex justify-between"><span className="text-[var(--muted)]">Goods received at cost</span><span className="tabular-nums">{fmtPaisa(caps._sum.subtotalPaisa ?? 0)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--muted)]">Capitalised landed charges</span><span className="tabular-nums">{fmtPaisa(caps._sum.landedPaisa ?? 0)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--muted)]">Expensed at receipt (not in stock)</span><span className="tabular-nums">{fmtPaisa(grnExpense)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--muted)]">Issues with zero recorded cost</span><span className="tabular-nums">{unresolved}</span></div>
            </div>
            {unresolved > 0 ? (
              <div className="mt-2 rounded-lg bg-[var(--warning-soft)] px-2.5 py-1.5 text-[11px] text-[var(--warning)]">
                {unresolved} sale line{unresolved === 1 ? "" : "s"} carried no FIFO cost, usually because stock was issued
                without a receipt. Gross profit on those lines is overstated until a GRN or adjustment supplies the cost.
              </div>
            ) : (
              <div className="mt-2 rounded-lg bg-[var(--success-soft)] px-2.5 py-1.5 text-[11px] text-[var(--success)]">
                Every issued line carried a recorded FIFO cost. No estimated or unresolved cost in this period.
              </div>
            )}
          </div>

          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Margin by material</h2></div>
            <div className="scroll-x">
              <table className="table">
                <thead><tr><th>Material</th><th className="num">Revenue</th><th className="num">Cost</th><th className="num">Margin</th><th className="num">%</th></tr></thead>
                <tbody>
                  {[...byMat.entries()].sort((a, b) => b[1].revenue - a[1].revenue).map(([id, v]) => (
                    <tr key={id}>
                      <td className="font-medium">{mName.get(id) ?? "Service / other"}</td>
                      <td className="num">{fmtPaisa(v.revenue)}</td>
                      <td className="num text-[var(--muted)]">{fmtPaisa(v.cost)}</td>
                      <td className="num font-semibold text-[var(--success)]">{fmtPaisa(v.revenue - v.cost)}</td>
                      <td className="num text-[var(--muted)]">{pct(v.revenue - v.cost, v.revenue)}</td>
                    </tr>
                  ))}
                  {byMat.size === 0 ? <tr><td colSpan={5}><div className="empty">No sales in this period</div></td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="section-title mb-2">What this statement does and does not include</h2>
        <ul className="space-y-1 text-[12px] text-[var(--muted)]">
          <li>• Booking advances are <b>not</b> revenue here — they are a liability until goods are delivered.</li>
          <li>• Supplier payments are settlements, not expenses; they never appear as a cost line.</li>
          <li>• Freight billed to clients ({fmtPaisa(freightBilled)}) sits in revenue; driver rent owed is a separate cost.</li>
          <li>• Waive-offs reduce receivables, not revenue, so they are not deducted here.</li>
          <li>• This is a management view of the store, not a certified or statutory financial statement.</li>
        </ul>
      </div>
    </div>
  );
}

function Row({ label, value, bold, rule, highlight }: { label: string; value: number; bold?: boolean; rule?: boolean; highlight?: boolean }) {
  return (
    <tr className={`${rule ? "border-t-2 border-[var(--line-strong)]" : ""} ${highlight ? "bg-[var(--surface-subtle)]" : ""}`}>
      <td className={`px-4 py-1.5 text-[13px] ${bold ? "font-semibold" : "text-[#35443e]"}`}>{label}</td>
      <td className={`num px-4 py-1.5 ${bold ? "font-bold" : ""} ${value < 0 ? "text-[var(--danger)]" : ""}`}>
        {value < 0 ? `(${fmtPaisa(-value)})` : fmtPaisa(value)}
      </td>
    </tr>
  );
}
