import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa, money } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function GrnList({
  searchParams,
}: { searchParams: { ok?: string; error?: string; q?: string } }) {
  await pageUser("grn");
  const q = (searchParams.q || "").trim();

  const grns = await prisma.grn.findMany({
    where: q ? { OR: [{ grnNo: { contains: q } }, { invoiceNo: { contains: q } }] } : {},
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  const suppliers = await prisma.supplier.findMany({ select: { id: true, name: true } });
  const supName = new Map(suppliers.map((s) => [s.id, s.name]));

  const live = grns.filter((g) => !g.isVoid);
  const totalGoods = live.reduce((a, b) => a + b.subtotalPaisa, 0);
  const totalLanded = live.reduce((a, b) => a + b.landedPaisa, 0);
  const totalExpense = live.reduce((a, b) => a + b.expensePaisa, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Goods receiving (GRN)</h1>
          <p className="text-[13px] text-[var(--muted)]">{live.length} live GRNs · {money(totalGoods)} goods received</p>
        </div>
        <div className="flex gap-2">
          <Link href="/grn/payables" className="btn-ghost">Payables</Link>
          <Link href="/grn/new" className="btn-primary">+ Receive GRN</Link>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><div className="kpi-label">Goods value</div><div className="kpi-value">{money(totalGoods)}</div></div>
        <div className="kpi"><div className="kpi-label">Capitalised in stock</div><div className="kpi-value">{money(totalLanded)}</div><div className="kpi-sub">Freight &amp; handling</div></div>
        <div className="kpi"><div className="kpi-label">Expensed at receipt</div><div className="kpi-value text-[var(--danger)]">{money(totalExpense)}</div><div className="kpi-sub">Not in stock cost</div></div>
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] p-3">
          <form action="/grn" className="flex gap-2">
            <input name="q" defaultValue={q} className="input max-w-xs" placeholder="Search GRN or invoice no…" />
            <button className="btn-ghost">Search</button>
            {q ? <Link href="/grn" className="btn-ghost">Clear</Link> : null}
          </form>
        </div>
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr>
                <th>GRN</th><th>Date</th><th>Supplier</th>
                <th className="hidden md:table-cell">Invoice</th>
                <th className="num">Goods</th><th className="num">Landed</th>
                <th className="num">Supplier credit</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {grns.map((g) => (
                <tr key={g.id} className={g.isVoid ? "opacity-50" : ""}>
                  <td className="font-mono text-[12px]"><Link href={`/grn/${g.id}`} className="link">{g.grnNo}</Link></td>
                  <td className="whitespace-nowrap text-[12px]">{dateLabel(g.date)}</td>
                  <td className="max-w-[170px] truncate">{supName.get(g.supplierId) ?? "—"}</td>
                  <td className="hidden md:table-cell font-mono text-[11px] text-[var(--muted)]">{g.invoiceNo || "—"}</td>
                  <td className="num">{fmtPaisa(g.subtotalPaisa)}</td>
                  <td className="num text-[var(--muted)]">{fmtPaisa(g.landedPaisa)}</td>
                  <td className="num font-semibold">{fmtPaisa(g.totalPaisa)}</td>
                  <td>{g.isVoid ? <span className="badge-red">Void</span> : <span className="badge-green">Live</span>}</td>
                </tr>
              ))}
              {grns.length === 0 ? <tr><td colSpan={8}><div className="empty">No GRNs yet. <Link href="/grn/new" className="link">Receive goods</Link></div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
