import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtMicro } from "@/lib/units";
import { fmtPaisa } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

export default async function MovementsPage({
  searchParams,
}: { searchParams: { kind?: string; material?: string } }) {
  await pageUser("stock");
  const materials = await prisma.material.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });

  const moves = await prisma.stockMovement.findMany({
    where: {
      ...(searchParams.kind ? { kind: searchParams.kind } : {}),
      ...(searchParams.material ? { materialId: Number(searchParams.material) } : {}),
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: 300,
  });
  const matName = new Map(materials.map((m) => [m.id, m.name]));
  const kinds = await prisma.stockMovement.groupBy({ by: ["kind"], _count: true });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Movement ledger</h1>
          <p className="text-[13px] text-[var(--muted)]">Every in and out, with its cost basis</p>
        </div>
        <Link href="/stock" className="btn-ghost">← Stock</Link>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/stock/movements" className={!searchParams.kind ? "btn-dark btn-sm" : "btn-ghost btn-sm"}>All</Link>
        {kinds.map((k) => (
          <Link key={k.kind} href={`/stock/movements?kind=${k.kind}`} className={searchParams.kind === k.kind ? "btn-dark btn-sm" : "btn-ghost btn-sm"}>
            {k.kind} <span className="opacity-60">{k._count}</span>
          </Link>
        ))}
      </div>

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Material</th><th>Kind</th><th>Source</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Value</th></tr></thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap text-[12px] text-[var(--muted)]">{dateLabel(m.date)}</td>
                  <td className="font-medium">{matName.get(m.materialId) ?? `#${m.materialId}`}</td>
                  <td><span className="badge-gray">{m.kind}</span></td>
                  <td className="font-mono text-[11px] text-[var(--muted)]">
                    {m.sourceType}{m.sourceId ? ` #${m.sourceId}` : ""}
                  </td>
                  <td className={`num font-semibold ${m.qtyMicro < 0 ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
                    {m.qtyMicro > 0 ? "+" : ""}{fmtMicro(m.qtyMicro, m.unit)}
                  </td>
                  <td className="num">{fmtPaisa(m.ratePaisa)}</td>
                  <td className="num">{fmtPaisa(Math.abs(m.costPaisa))}</td>
                </tr>
              ))}
              {moves.length === 0 ? <tr><td colSpan={7}><div className="empty">No movements</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
