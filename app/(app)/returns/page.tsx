import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ReturnsPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("returns");
  const [returns, clients] = await Promise.all([
    prisma.materialReturn.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], include: { items: true } }),
    prisma.client.findMany({ select: { id: true, name: true } }),
  ]);
  const cName = new Map(clients.map((c) => [c.id, c.name]));
  const live = returns.filter((r) => !r.isVoid);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight">Returns</h1>
          <p className="text-[13px] text-[#6f6a62]">
            {live.length} returns · {fmtPaisa(live.reduce((a, b) => a + b.totalPaisa, 0))} credited
          </p>
        </div>
        <Link href="/returns/new" className="btn-primary">+ Record Return</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Return</th><th>Date</th><th>Client</th><th className="num">Credit</th><th className="num">Items</th><th>Reason</th></tr></thead>
            <tbody>
              {returns.map((r) => (
                <tr key={r.id} className={r.isVoid ? "opacity-50" : ""}>
                  <td className="font-mono text-[12px]">{r.returnNo}</td>
                  <td className="whitespace-nowrap text-[12px]">{dateLabel(r.date)}</td>
                  <td>{r.clientId ? cName.get(r.clientId) ?? "—" : "—"}</td>
                  <td className="num font-semibold">{fmtPaisa(r.totalPaisa)}</td>
                  <td className="num text-[#6f6a62]">{r.items.length}</td>
                  <td className="max-w-[180px] truncate text-[#6f6a62]">{r.reason || "—"}</td>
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
