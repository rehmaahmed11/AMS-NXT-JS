import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ReturnsPage({
  searchParams,
}: {
  searchParams: { ok?: string; error?: string; open?: string };
}) {
  await pageUser("returns");
  const openId = Number(searchParams.open) || 0;
  const [returns, clients, materials, sales] = await Promise.all([
    prisma.materialReturn.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], include: { items: true } }),
    prisma.client.findMany({ select: { id: true, name: true } }),
    prisma.material.findMany({ select: { id: true, name: true } }),
    prisma.directSale.findMany({ select: { id: true, billNo: true } }),
  ]);
  const cName = new Map(clients.map((c) => [c.id, c.name]));
  const mName = new Map(materials.map((material) => [material.id, material.name]));
  const billNo = new Map(sales.map((sale) => [sale.id, sale.billNo]));
  const live = returns.filter((r) => !r.isVoid);
  const opened = openId ? returns.find((r) => r.id === openId) : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Returns</h1>
          <p className="text-[13px] text-[var(--muted)]">
            {live.length} returns · {fmtPaisa(live.reduce((a, b) => a + b.totalPaisa, 0))} credited
          </p>
        </div>
        <Link href="/returns/new" className="btn-primary">+ Record Return</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>
      {openId && !opened ? <Banner kind="error">That return could not be found.</Banner> : null}

      {opened ? (
        <div className="card card-pad space-y-3" id={`return-${opened.id}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Return {opened.returnNo}</h2>
              <p className="text-[12px] text-[var(--muted)]">
                {dateLabel(opened.date)} · {opened.clientId ? cName.get(opened.clientId) ?? "—" : "—"}
                {opened.saleId ? ` · ${billNo.get(opened.saleId) ?? `Sale #${opened.saleId}`}` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              {opened.saleId ? <Link href={`/sales/${opened.saleId}`} className="btn-ghost btn-sm">View bill</Link> : null}
              <Link href="/returns" className="btn-ghost btn-sm">Close</Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="kpi"><div className="kpi-label">Credit</div><div className="kpi-value">{fmtPaisa(opened.totalPaisa)}</div></div>
            <div className="kpi"><div className="kpi-label">Cash refunded</div><div className="kpi-value">{fmtPaisa(opened.refundPaisa)}</div></div>
            <div className="kpi"><div className="kpi-label">Account reduction</div><div className="kpi-value">{fmtPaisa(opened.totalPaisa - opened.refundPaisa)}</div></div>
          </div>
          <div className="scroll-x">
            <table className="table">
              <thead><tr><th>Material</th><th className="num">Quantity</th><th className="num">Credit</th></tr></thead>
              <tbody>
                {opened.items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.materialId ? mName.get(item.materialId) ?? `Material #${item.materialId}` : "Service / non-stock line"}</td>
                    <td className="num text-[var(--muted)]">{fmtMicro(item.qtyMicro, item.unit)}</td>
                    <td className="num font-semibold">{fmtPaisa(item.amountPaisa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {opened.reason || opened.notes ? (
            <p className="text-[12px] text-[var(--muted)]">{[opened.reason, opened.notes].filter(Boolean).join(" · ")}</p>
          ) : null}
        </div>
      ) : null}

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Return</th><th>Date</th><th>Client</th><th className="num">Credit</th><th className="num">Items</th><th>Reason</th></tr></thead>
            <tbody>
              {returns.map((r) => (
                <tr key={r.id} id={`return-row-${r.id}`} className={`${r.isVoid ? "opacity-50" : ""} ${opened?.id === r.id ? "bg-[var(--brand-soft)]/40" : ""}`}>
                  <td className="font-mono text-[12px]"><Link href={`/returns?open=${r.id}`} className="hover:text-[var(--brand)]">{r.returnNo}</Link></td>
                  <td className="whitespace-nowrap text-[12px]">{dateLabel(r.date)}</td>
                  <td>{r.clientId ? cName.get(r.clientId) ?? "—" : "—"}</td>
                  <td className="num font-semibold">{fmtPaisa(r.totalPaisa)}</td>
                  <td className="num text-[var(--muted)]">{r.items.length}</td>
                  <td className="max-w-[180px] truncate text-[var(--muted)]">{r.reason || "—"}</td>
                </tr>
              ))}
              {returns.length === 0 ? <tr><td colSpan={6}><div className="empty">No returns yet</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
