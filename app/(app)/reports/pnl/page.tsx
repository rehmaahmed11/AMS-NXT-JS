import { pageUser } from "@/lib/guard";
import { fmtPaisa, money, pct } from "@/lib/money";
import { profitAndLoss } from "@/lib/pnl";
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
  const p = await profitAndLoss(f, t);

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
        <div className="kpi"><div className="kpi-label">Net revenue</div><div className="kpi-value">{money(p.netRevenue)}</div></div>
        <div className="kpi"><div className="kpi-label">Cost of goods</div><div className="kpi-value">{money(p.netCogs)}</div><div className="kpi-sub">FIFO landed cost, net of returns</div></div>
        <div className="kpi"><div className="kpi-label">Recorded-cost gross profit</div><div className={`kpi-value ${p.grossProfit >= 0 ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{money(p.grossProfit)}</div><div className="kpi-sub">{pct(p.grossProfit, p.recordedRevenue)}% margin</div></div>
        <div className="kpi"><div className="kpi-label">Net profit</div><div className={`kpi-value ${p.netProfit >= 0 ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{money(p.netProfit)}</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Income statement</h2></div>
          <table className="table">
            <tbody>
              <Row label="Gross sales" value={p.grossSales} bold />
              {p.discounts ? <Row label="Less: discounts given" value={-p.discounts} /> : null}
              {p.freightBilled ? <Row label="Delivery charges billed" value={p.freightBilled} /> : null}
              <Row label="Less: return credits" value={-p.returnCredits} />
              <Row label="Net revenue" value={p.netRevenue} bold rule />
              <Row label="Cost of goods sold (FIFO)" value={-p.cogs} />
              <Row label="Add back: cost of returned goods" value={p.returnCost} />
              <Row label="Reported gross profit" value={p.reportedGrossProfit} bold rule />
              {p.unresolvedSaleRevenue ? <Row label="Less: revenue with unresolved cost" value={-p.unresolvedSaleRevenue} /> : null}
              {p.unresolvedReturnCredits ? <Row label="Add back: return credits with unresolved cost" value={p.unresolvedReturnCredits} /> : null}
              <Row label="Gross profit on recorded cost" value={p.grossProfit} bold rule highlight />
              {p.grnExpense ? <Row label="GRN charges expensed at receipt" value={-p.grnExpense} /> : null}
              {p.driverRentExpense ? <Row label="Driver rent expense" value={-p.driverRentExpense} /> : null}
              {[...p.opex.entries()].sort((a, b) => b[1] - a[1]).map(([name, value]) => <Row key={name} label={name} value={-value} />)}
              {p.otherIncome ? <Row label="Other income" value={p.otherIncome} /> : null}
              {p.waiveLoss ? <Row label="Receivable waive-offs (loss)" value={-p.waiveLoss} /> : null}
              {p.driverWaiveGain ? <Row label="Driver rent waive-offs (gain)" value={p.driverWaiveGain} /> : null}
              {p.reconciliationLoss ? <Row label="Reconciliation losses" value={-p.reconciliationLoss} /> : null}
              {p.reconciliationGain ? <Row label="Reconciliation excess" value={p.reconciliationGain} /> : null}
              <Row label="Net profit" value={p.netProfit} bold rule highlight />
            </tbody>
          </table>
        </div>

        <div className="space-y-4">
          <div className="card card-pad">
            <h2 className="section-title mb-2">Cost basis disclosure</h2>
            <div className="space-y-1.5 text-[12px]">
              <div className="flex justify-between"><span className="text-[var(--muted)]">Goods received at cost</span><span className="tabular-nums">{fmtPaisa(p.goodsReceived)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--muted)]">Capitalised landed charges</span><span className="tabular-nums">{fmtPaisa(p.landedCharges)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--muted)]">Expensed at receipt (not in stock)</span><span className="tabular-nums">{fmtPaisa(p.grnExpense)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--muted)]">Lines with unresolved cost</span><span className="tabular-nums">{p.unresolvedCount}</span></div>
              <div className="flex justify-between"><span className="text-[var(--muted)]">Revenue excluded from profit</span><span className="tabular-nums">{fmtPaisa(p.unresolvedSaleRevenue - p.unresolvedReturnCredits)}</span></div>
            </div>
            {p.unresolvedCount > 0 ? (
              <div className="mt-2 rounded-lg bg-[var(--warning-soft)] px-2.5 py-1.5 text-[11px] text-[var(--warning)]">
                {p.unresolvedCount} line{p.unresolvedCount === 1 ? "" : "s"} carried no known FIFO cost. Their revenue remains visible in net revenue but is excluded from recorded-cost profit.
              </div>
            ) : (
              <div className="mt-2 rounded-lg bg-[var(--success-soft)] px-2.5 py-1.5 text-[11px] text-[var(--success)]">Every issued or returned line carried a recorded FIFO cost.</div>
            )}
            <div className="mt-2 text-[11px] text-[var(--muted)]">Formula check: {fmtPaisa(p.formulaCheck)} (must be zero).</div>
          </div>

          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Margin by material</h2></div>
            <div className="scroll-x">
              <table className="table">
                <thead><tr><th>Material</th><th className="num">Revenue</th><th className="num">Cost</th><th className="num">Margin</th><th className="num">%</th></tr></thead>
                <tbody>
                  {[...p.byMaterial].sort((a, b) => b.revenue - a.revenue).map((row) => (
                    <tr key={row.id}>
                      <td className="font-medium">{row.name}</td>
                      <td className="num">{fmtPaisa(row.revenue)}</td>
                      <td className="num text-[var(--muted)]">{fmtPaisa(row.cost)}</td>
                      <td className={`num font-semibold ${row.revenue - row.cost >= 0 ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{fmtPaisa(row.revenue - row.cost)}</td>
                      <td className="num text-[var(--muted)]">{pct(row.revenue - row.cost, row.revenue)}</td>
                    </tr>
                  ))}
                  {p.byMaterial.length === 0 ? <tr><td colSpan={5}><div className="empty">No sales in this period</div></td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="section-title mb-2">What this statement does and does not include</h2>
        <ul className="space-y-1 text-[12px] text-[var(--muted)]">
          <li>• Booking advances are <b>not</b> revenue; only delivered sales appear here.</li>
          <li>• Supplier payments, driver payments, loans and account transfers are settlements, not P&amp;L events.</li>
          <li>• Freight billed to clients ({fmtPaisa(p.freightBilled)}) is revenue; driver rent owed is a separate cost.</li>
          <li>• Return credits reduce revenue once. Cash refunds are money movements and do not reduce revenue again.</li>
          <li>• Unresolved-cost revenue is disclosed and excluded from recorded-cost profit.</li>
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
