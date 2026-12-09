import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

export default async function ExplorerPage({
  searchParams,
}: { searchParams: { bill?: string; client?: string; material?: string } }) {
  await pageUser("reports");

  const [sales, grns, clients, materials] = await Promise.all([
    prisma.directSale.findMany({
      where: {
        ...(searchParams.bill ? { billNo: { contains: searchParams.bill } } : {}),
        ...(searchParams.client ? { clientId: Number(searchParams.client) } : {}),
        ...(searchParams.material ? { items: { some: { materialId: Number(searchParams.material) } } } : {}),
      },
      orderBy: [{ date: "desc" }],
      take: 100,
      include: { items: true },
    }),
    prisma.grn.findMany({
      where: {
        ...(searchParams.bill ? { OR: [{ grnNo: { contains: searchParams.bill } }, { invoiceNo: { contains: searchParams.bill } }] } : {}),
        ...(searchParams.material ? { items: { some: { materialId: Number(searchParams.material) } } } : {}),
      },
      orderBy: [{ date: "desc" }],
      take: 50,
      include: { items: true },
    }),
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.material.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const mats = await prisma.material.findMany({ select: { id: true, name: true, unit: true } });
  const mName = new Map(mats.map((m) => [m.id, m.name]));
  const hasFilter = !!(searchParams.bill || searchParams.client || searchParams.material);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title">Transaction explorer</h1>
        <p className="text-[13px] text-[var(--muted)]">Trace a bill, a receipt, a client or a material across modules</p>
      </div>

      <form action="/reports/explorer" className="card flex flex-wrap items-end gap-2 p-3">
        <div className="min-w-[160px] flex-1">
          <label className="label">Bill / GRN / invoice no.</label>
          <input name="bill" defaultValue={searchParams.bill} className="input" placeholder="SALE-2026-000001" />
        </div>
        <div>
          <label className="label">Client</label>
          <select name="client" defaultValue={searchParams.client ?? ""} className="select w-48">
            <option value="">Any client</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Material</label>
          <select name="material" defaultValue={searchParams.material ?? ""} className="select w-48">
            <option value="">Any material</option>
            {materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <button className="btn-primary">Search</button>
        {hasFilter ? <Link href="/reports/explorer" className="btn-ghost">Clear</Link> : null}
      </form>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Sales ({sales.length})</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Bill</th><th>Date</th><th>Client</th><th>Type</th><th className="num">Total</th><th className="num">Due</th><th className="num">Cost</th></tr></thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id} className={s.isVoid ? "opacity-50" : ""}>
                  <td className="font-mono text-[12px]"><Link href={`/sales/${s.id}`} className="link">{s.billNo}</Link></td>
                  <td className="whitespace-nowrap text-[12px]">{dateLabel(s.date)}</td>
                  <td className="max-w-[160px] truncate">{s.clientName}</td>
                  <td><span className="badge-gray">{s.category.replace("_", " ")}</span></td>
                  <td className="num font-semibold">{fmtPaisa(s.totalPaisa)}</td>
                  <td className="num">{s.duePaisa ? fmtPaisa(s.duePaisa) : "—"}</td>
                  <td className="num text-[var(--muted)]">{fmtPaisa(s.costPaisa)}</td>
                </tr>
              ))}
              {sales.length === 0 ? <tr><td colSpan={7}><div className="empty">No matching sales</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Receiving ({grns.length})</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>GRN</th><th>Date</th><th>Invoice</th><th className="num">Goods</th><th className="num">Landed</th><th className="num">Expensed</th><th>Items</th></tr></thead>
            <tbody>
              {grns.map((g) => (
                <tr key={g.id} className={g.isVoid ? "opacity-50" : ""}>
                  <td className="font-mono text-[12px]"><Link href={`/grn/${g.id}`} className="link">{g.grnNo}</Link></td>
                  <td className="whitespace-nowrap text-[12px]">{dateLabel(g.date)}</td>
                  <td className="font-mono text-[11px] text-[var(--muted)]">{g.invoiceNo || "—"}</td>
                  <td className="num">{fmtPaisa(g.subtotalPaisa)}</td>
                  <td className="num">{fmtPaisa(g.landedPaisa)}</td>
                  <td className="num">{fmtPaisa(g.expensePaisa)}</td>
                  <td className="text-[11px] text-[var(--muted)]">{g.items.map((i) => mName.get(i.materialId)).join(", ")}</td>
                </tr>
              ))}
              {grns.length === 0 ? <tr><td colSpan={7}><div className="empty">No matching receipts</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
