import Link from "next/link";
import { Plus, ShoppingCart } from "lucide-react";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa, money } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";
import { Banner, Tabs } from "@/components/ui";
import { deleteDraft } from "./actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

const CATS = ["CASH", "CREDIT", "OPEN_KHATA", "BOOKING", "MIXED"] as const;

export default async function SalesPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; q?: string; tab?: string; from?: string; to?: string } }) {
  const user = await pageUser("sales");
  const q = (searchParams.q || "").trim();
  const tab = searchParams.tab || "all";

  const where: Record<string, unknown> = {};
  if (q) where.OR = [{ billNo: { contains: q } }, { clientName: { contains: q } }];
  if (tab !== "all" && CATS.includes(tab as (typeof CATS)[number])) where.category = tab;
  if (searchParams.from || searchParams.to) {
    where.date = {
      ...(searchParams.from ? { gte: new Date(searchParams.from) } : {}),
      ...(searchParams.to ? { lte: new Date(new Date(searchParams.to).getTime() + 864e5) } : {}),
    };
  }

  const [sales, drafts] = await Promise.all([
    prisma.directSale.findMany({ where, orderBy: [{ date: "desc" }, { id: "desc" }], take: 300 }),
    prisma.directSaleDraft.findMany({ where: { createdBy: user.username }, orderBy: { updatedAt: "desc" }, take: 5 }),
  ]);

  const live = sales.filter((s) => !s.isVoid);
  const totalSales = live.reduce((a, b) => a + b.totalPaisa, 0);
  const totalDue = live.reduce((a, b) => a + b.duePaisa, 0);
  const totalCost = live.reduce((a, b) => a + b.costPaisa, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--brand)]"><ShoppingCart size={12} /> Revenue workspace</div>
          <h1 className="page-title">Sales register</h1>
          <p className="page-subtitle">{live.length} bills · {money(totalSales)} billed across the current view</p>
        </div>
        <Link href="/sales/new" className="btn-primary"><Plus size={15} /> New Sale</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="kpi"><div className="kpi-label">Billed</div><div className="kpi-value">{money(totalSales)}</div></div>
        <div className="kpi"><div className="kpi-label">Outstanding</div><div className="kpi-value text-[var(--danger)]">{money(totalDue)}</div></div>
        <div className="kpi"><div className="kpi-label">Cost of goods (FIFO)</div><div className="kpi-value">{money(totalCost)}</div></div>
        <div className="kpi"><div className="kpi-label">Gross margin</div><div className="kpi-value text-[var(--success)]">{money(totalSales - totalCost)}</div></div>
      </div>

      {drafts.length ? (
        <div className="card card-pad">
          <h2 className="section-title mb-2">Saved drafts</h2>
          <div className="space-y-1">
            {drafts.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-md bg-[var(--surface-subtle)] px-3 py-2">
                <span className="text-[13px]">{d.key} <span className="text-[11px] text-[var(--muted)]">· {d.createdBy} · {dateLabel(d.updatedAt)}</span></span>
                <div className="flex items-center gap-1">
                  <Link href={`/sales/new?draft=${d.id}`} className="btn-ghost btn-sm">Resume</Link>
                  <form action={deleteDraft}>
      <CsrfInput /><input type="hidden" name="id" value={d.id} /><button className="btn-ghost btn-sm">Discard</button></form>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="card">
        <div className="p-3">
          <Tabs
            tabs={[{ key: "all", label: "All" }, ...CATS.map((c) => ({ key: c, label: c.replace("_", " ") }))]}
            active={tab}
            base="/sales"
          />
        </div>
        <div className="border-b border-[var(--line)] p-3">
          <form action="/sales" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="tab" value={tab} />
            <input name="q" defaultValue={q} className="input max-w-xs" placeholder="Bill no. or client…" />
            <input type="date" name="from" defaultValue={searchParams.from} className="input w-40" />
            <input type="date" name="to" defaultValue={searchParams.to} className="input w-40" />
            <button className="btn-ghost">Filter</button>
            <Link href="/sales" className="btn-ghost">Clear</Link>
          </form>
        </div>
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr><th>Bill</th><th>Date</th><th>Client</th><th className="hidden sm:table-cell">Type</th>
                <th className="num">Total</th><th className="num">Paid</th><th className="num">Due</th><th>Status</th></tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id} className={s.isVoid ? "opacity-50" : ""}>
                  <td className="font-mono text-[12px]"><Link href={`/sales/${s.id}`} className="link">{s.billNo}</Link></td>
                  <td className="whitespace-nowrap text-[12px]">{dateLabel(s.date)}</td>
                  <td className="max-w-[160px] truncate">{s.clientName}</td>
                  <td className="hidden sm:table-cell"><span className="badge-gray">{s.category.replace("_", " ")}</span></td>
                  <td className="num font-semibold">{fmtPaisa(s.totalPaisa)}</td>
                  <td className="num text-[var(--success)]">{fmtPaisa(s.paidNowPaisa)}</td>
                  <td className="num">{s.duePaisa > 0 ? <span className="font-semibold text-[var(--danger)]">{fmtPaisa(s.duePaisa)}</span> : <span className="text-[var(--muted)]">—</span>}</td>
                  <td>{s.isVoid ? <span className="badge-red">Void</span> : s.duePaisa > 0 ? <span className="badge-amber">Unpaid</span> : <span className="badge-green">Paid</span>}</td>
                </tr>
              ))}
              {sales.length === 0 ? <tr><td colSpan={8}><div className="empty">No sales match. <Link href="/sales/new" className="link">Create a bill</Link></div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
