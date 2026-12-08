import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa, money } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function BillsPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; tab?: string } }) {
  await pageUser("bills");
  const tab = searchParams.tab || "PENDING";

  const [pending, all] = await Promise.all([
    prisma.pendingBill.findMany({ where: { status: tab === "ALL" ? undefined : tab }, orderBy: { entrySeq: "desc" }, take: 200 }),
    prisma.pendingBill.count(),
  ]);

  const counts = await prisma.pendingBill.groupBy({ by: ["status"], _count: true });
  const countOf = new Map(counts.map((c) => [c.status, c._count]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight">Bills &amp; printing</h1>
          <p className="text-[13px] text-[#6f6a62]">
            {countOf.get("PENDING") ?? 0} awaiting print · {countOf.get("PRINTED") ?? 0} printed · {all} total
          </p>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="flex gap-1">
        {[
          ["PENDING", "Awaiting print"],
          ["PRINTED", "Printed"],
          ["ARCHIVED", "Archived"],
          ["ALL", "All"],
        ].map(([k, l]) => (
          <Link key={k} href={`/bills?tab=${k}`} className={tab === k ? "btn-dark btn-sm" : "btn-ghost btn-sm"}>
            {l}
          </Link>
        ))}
      </div>

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr><th>#</th><th>Bill no.</th><th>Type</th><th className="num">Amount</th><th>Status</th><th className="text-right">Print</th></tr>
            </thead>
            <tbody>
              {pending.map((b) => (
                <tr key={b.id}>
                  <td className="text-[12px] text-[#8a857d]">{b.entrySeq}</td>
                  <td className="font-mono text-[12px]">
                    {b.sourceModule === "sales" ? (
                      <Link href={`/sales/${b.sourceId}`} className="link">{b.sourceBillNo}</Link>
                    ) : b.sourceBillNo}
                  </td>
                  <td><span className="badge-gray">{b.transactionType.replace("_", " ") || b.billKind}</span></td>
                  <td className="num font-semibold">{fmtPaisa(b.amountPaisa)}</td>
                  <td>
                    {b.status === "PENDING" ? <span className="badge-amber">Awaiting print</span> :
                     b.status === "PRINTED" ? <span className="badge-green">Printed</span> :
                     <span className="badge-gray">Archived</span>}
                  </td>
                  <td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Link href={`/bills/${b.sourceId}?lang=EN`} className="btn-ghost btn-sm">EN</Link>
                      <Link href={`/bills/${b.sourceId}?lang=UR`} className="btn-ghost btn-sm">UR</Link>
                    </div>
                  </td>
                </tr>
              ))}
              {pending.length === 0 ? <tr><td colSpan={6}><div className="empty">Nothing in this list</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
