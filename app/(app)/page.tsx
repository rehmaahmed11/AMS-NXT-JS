import Link from "next/link";
import {
  ArrowDownToLine, ArrowRight, ArrowUpRight, Banknote, CalendarDays,
  CheckCircle2, CircleDollarSign, Clock3, Package, ReceiptText,
  ShoppingCart, TrendingUp, Wallet,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { money, fmtPaisa } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { accountBalance, clientBalance, supplierBalance } from "@/lib/ledger";
import { profitAndLoss } from "@/lib/pnl";

export const dynamic = "force-dynamic";

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export default async function Dashboard() {
  const u = await pageUser();
  const today = startOfToday();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - 6);

  const [
    cashAccounts, salesToday, salesMonth, grnsMonth, pendingBills,
    openBookings, promiseDue, taskerOpen, stockMoves, materials,
    recentSales, recentGrns, weekSales,
  ] = await Promise.all([
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" } }),
    prisma.directSale.aggregate({ where: { isVoid: false, date: { gte: today } }, _sum: { totalPaisa: true }, _count: true }),
    prisma.directSale.aggregate({ where: { isVoid: false, date: { gte: monthStart } }, _sum: { totalPaisa: true, costPaisa: true }, _count: true }),
    prisma.grn.aggregate({ where: { isVoid: false, date: { gte: monthStart } }, _sum: { totalPaisa: true }, _count: true }),
    prisma.pendingBill.count({ where: { status: "PENDING" } }),
    prisma.booking.findMany({ where: { status: { in: ["OPEN", "PARTIAL"] } } }),
    prisma.paymentPromise.findMany({ where: { status: "OPEN", dueAt: { lte: new Date(today.getTime() + 7 * 864e5) } }, orderBy: { dueAt: "asc" }, take: 5 }),
    prisma.taskerTask.findMany({ where: { status: { notIn: ["DELIVERED"] }, cancelledAt: null }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.stockMovement.findMany({ select: { materialId: true, unit: true, qtyMicro: true } }),
    prisma.material.findMany({ where: { isActive: true } }),
    prisma.directSale.findMany({ where: { isVoid: false }, orderBy: { date: "desc" }, take: 6 }),
    prisma.grn.findMany({ where: { isVoid: false }, orderBy: { date: "desc" }, take: 5 }),
    prisma.directSale.findMany({ where: { isVoid: false, date: { gte: weekStart } }, select: { date: true, totalPaisa: true } }),
  ]);

  let cashTotal = 0;
  let bankTotal = 0;
  for (const a of cashAccounts) {
    const bal = await accountBalance(prisma as never, a.id);
    if (a.kind === "CASH") cashTotal += bal;
    else bankTotal += bal;
  }

  const clients = await prisma.client.findMany({ where: { isActive: true }, select: { id: true, name: true } });
  const clientNames = new Map(clients.map((c) => [c.id, c.name]));
  let receivable = 0;
  let owingClients = 0;
  for (const c of clients) {
    const balance = await clientBalance(c.id);
    receivable += Math.max(0, balance);
    if (balance > 0) owingClients++;
  }
  const suppliers = await prisma.supplier.findMany({ where: { isActive: true }, select: { id: true } });
  let payable = 0;
  let owingSuppliers = 0;
  for (const s of suppliers) {
    const balance = await supplierBalance(s.id);
    payable += Math.max(0, balance);
    if (balance > 0) owingSuppliers++;
  }

  const byUnit = new Map<string, number>();
  const perMaterial = new Map<string, { id: number; unit: string; qty: number }>();
  for (const m of stockMoves) {
    byUnit.set(m.unit, (byUnit.get(m.unit) ?? 0) + m.qtyMicro);
    const k = `${m.materialId}:${m.unit}`;
    const cur = perMaterial.get(k) ?? { id: m.materialId, unit: m.unit, qty: 0 };
    cur.qty += m.qtyMicro;
    perMaterial.set(k, cur);
  }
  const nameOf = new Map(materials.map((m) => [m.id, m.name]));
  const stockRows = [...perMaterial.values()].map((v) => ({ ...v, name: nameOf.get(v.id) ?? "Unknown material" })).filter((r) => Math.abs(r.qty) > 0).sort((a, b) => a.name.localeCompare(b.name));

  const monthPnl = await profitAndLoss(monthStart, new Date(today.getTime() + 864e5 - 1));
  const grossProfit = monthPnl.grossProfit;
  const bookingOpenValue = openBookings.reduce((a, b) => a + Math.max(0, b.totalPaisa - b.deliveredPaisa), 0);
  const bookingAdvancesHeld = openBookings.reduce((a, b) => a + Math.max(0, Math.min(b.totalPaisa - b.deliveredPaisa, b.advancePaisa - b.deliveredPaisa)), 0);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    const key = date.toISOString().slice(0, 10);
    const sales = weekSales.filter((sale) => sale.date.toISOString().slice(0, 10) === key);
    return { key, day: date.toLocaleDateString("en-GB", { weekday: "short" }), date: date.getDate(), total: sales.reduce((sum, sale) => sum + sale.totalPaisa, 0) };
  });
  const weekMax = Math.max(...weekDays.map((day) => day.total), 1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--brand)]"><span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" /> Business overview</div>
          <h1 className="page-title">Good day, {u.fullName.split(" ")[0]}</h1>
          <p className="page-subtitle">Here&apos;s what&apos;s happening across your business today.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 hidden items-center gap-1.5 text-[11px] text-[var(--muted)] xl:flex"><CalendarDays size={14} />{today.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
          <Link href="/sales/new" className="btn-primary"><ShoppingCart size={15} /> New Sale</Link>
          <Link href="/grn/new" className="btn-ghost"><ArrowDownToLine size={15} /> Receive GRN</Link>
        </div>
      </div>

      <section aria-label="Key business metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Cash on hand" value={money(cashTotal)} note={`Bank balance ${money(bankTotal)}`} icon={Banknote} href="/accounts" />
        <MetricCard label="Receivables" value={money(receivable)} note={`${owingClients} client${owingClients === 1 ? "" : "s"} with an open balance`} icon={ReceiptText} href="/collections/receivables" tone="amber" />
        <MetricCard label="Supplier payables" value={money(payable)} note={`${owingSuppliers} supplier${owingSuppliers === 1 ? "" : "s"} awaiting payment`} icon={Wallet} href="/grn/payables" tone="red" />
        <MetricCard label="Sales this month" value={money(salesMonth._sum.totalPaisa ?? 0)} note={`${salesMonth._count} bill${salesMonth._count === 1 ? "" : "s"} · Today ${money(salesToday._sum.totalPaisa ?? 0)}`} icon={TrendingUp} href="/sales" tone="green" />
      </section>

      <div className="grid gap-5 xl:grid-cols-12">
        <section className="card xl:col-span-8" aria-labelledby="sales-pulse-title">
          <div className="panel-header">
            <div><h2 id="sales-pulse-title" className="section-title">Sales pulse</h2><p className="mt-1 text-[11px] text-[var(--muted)]">Billed value over the last 7 days</p></div>
            <Link href="/sales" className="link flex items-center gap-1 text-[12px]">Sales register <ArrowUpRight size={14} /></Link>
          </div>
          <div className="grid gap-5 p-5 md:grid-cols-[1fr_190px]">
            <div>
              <div className="mb-5 flex items-baseline gap-2"><span className="text-[28px] font-semibold tracking-[-.04em]">{money(weekDays.reduce((sum, day) => sum + day.total, 0))}</span><span className="text-[11px] text-[var(--muted)]">this week</span></div>
              <div className="flex h-36 items-end gap-2 sm:gap-3" role="img" aria-label={`Seven day sales: ${weekDays.map((day) => `${day.day} ${money(day.total)}`).join(", ")}`}>
                {weekDays.map((day, index) => (
                  <div key={day.key} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                    <span className="whitespace-nowrap text-[9px] font-medium text-[var(--muted)] opacity-0 transition-opacity group-hover:opacity-100">{money(day.total)}</span>
                    <div className="flex w-full flex-1 items-end rounded-md bg-[var(--surface-subtle)]">
                      <div className={`w-full rounded-md transition-colors ${index === 6 ? "bg-[var(--brand)]" : "bg-[#6ea28c] group-hover:bg-[#4f8b73]"}`} style={{ height: `${Math.max(day.total > 0 ? 5 : 1, (day.total / weekMax) * 100)}%` }} />
                    </div>
                    <span className={`text-[10px] ${index === 6 ? "font-bold text-[var(--brand)]" : "text-[var(--muted)]"}`}>{day.day}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 border-t border-[var(--line)] pt-4 md:grid-cols-1 md:border-l md:border-t-0 md:pl-5 md:pt-0">
              <PulseStat label="Gross profit" value={money(grossProfit)} note="This month · recorded FIFO cost" positive />
              <PulseStat label="Purchases" value={money(grnsMonth._sum.totalPaisa ?? 0)} note={`${grnsMonth._count} GRNs this month`} />
              <PulseStat label="Booking advances" value={money(bookingAdvancesHeld)} note={`${money(bookingOpenValue)} undelivered`} />
            </div>
          </div>
        </section>

        <section className="card xl:col-span-4" aria-labelledby="attention-title">
          <div className="panel-header"><div><h2 id="attention-title" className="section-title">Needs attention</h2><p className="mt-1 text-[11px] text-[var(--muted)]">Open items that may need action</p></div><Clock3 size={17} className="text-[var(--warning)]" /></div>
          <div className="space-y-1 p-3">
            <QuickRow href="/bills" label="Bills awaiting print" value={pendingBills} icon={ReceiptText} />
            <QuickRow href="/bookings" label="Open bookings" value={openBookings.length} icon={CalendarDays} />
            <QuickRow href="/collections/promises" label="Payment promises due" value={promiseDue.length} icon={Clock3} />
            <QuickRow href="/tasker" label="Tasks in progress" value={taskerOpen.length} icon={CheckCircle2} />
          </div>
          <div className="mx-5 mb-5 rounded-lg border border-[#dbe8df] bg-[var(--brand-soft)] p-3.5">
            <div className="flex items-start gap-2.5"><CircleDollarSign size={16} className="mt-0.5 shrink-0 text-[var(--brand)]" /><div><div className="text-[12px] font-semibold text-[#255444]">Keep collections moving</div><p className="mt-1 text-[11px] leading-5 text-[#527063]">Review outstanding client balances and record receipts from the receivables workspace.</p><Link href="/collections/receivables" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand)]">Review receivables <ArrowRight size={12} /></Link></div></div>
          </div>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        <section className="card xl:col-span-4" aria-labelledby="stock-title">
          <div className="panel-header"><h2 id="stock-title" className="section-title">Stock on hand</h2><Link href="/stock" className="link flex items-center gap-1 text-[12px]">View stock <ArrowUpRight size={14} /></Link></div>
          <div className="divide-y divide-[#edf0ea] px-5">
            {stockRows.slice(0, 7).map((row) => (
              <div key={`${row.id}:${row.unit}`} className="flex items-center gap-3 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--muted)]"><Package size={14} /></span>
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{row.name}</span>
                <span className={`shrink-0 text-[12px] font-semibold ${row.qty < 0 ? "text-[var(--danger)]" : "text-[var(--ink)]"}`}>{fmtMicro(row.qty, row.unit)}</span>
              </div>
            ))}
            {stockRows.length === 0 ? <EmptyState label="No stock recorded yet" /> : null}
          </div>
          <div className="border-t border-[var(--line)] px-5 py-3 text-[10px] text-[var(--muted)]">Units are tracked separately · {[...byUnit.keys()].join(" · ")}</div>
        </section>

        <section className="card min-w-0 xl:col-span-8" aria-labelledby="recent-sales-title">
          <div className="panel-header"><div><h2 id="recent-sales-title" className="section-title">Recent sales</h2><p className="mt-1 text-[11px] text-[var(--muted)]">Latest bills across all sale types</p></div><Link href="/sales" className="link flex items-center gap-1 text-[12px]">Full register <ArrowUpRight size={14} /></Link></div>
          <div className="scroll-x">
            <table className="table">
              <thead><tr><th>Bill</th><th>Client</th><th className="num">Total</th><th className="num">Due</th><th>Status</th></tr></thead>
              <tbody>
                {recentSales.map((sale) => (
                  <tr key={sale.id}>
                    <td><Link href={`/sales/${sale.id}`} className="link font-mono text-[11px]">{sale.billNo}</Link><div className="mt-0.5 text-[10px] text-[var(--muted)]">{sale.date.toISOString().slice(0, 10)}</div></td>
                    <td className="max-w-[180px] truncate font-medium">{sale.clientName || "Walk-in client"}</td>
                    <td className="num font-semibold">{fmtPaisa(sale.totalPaisa)}</td>
                    <td className="num">{sale.duePaisa > 0 ? <span className="font-semibold text-[var(--danger)]">{fmtPaisa(sale.duePaisa)}</span> : <span className="text-[var(--faint)]">—</span>}</td>
                    <td><span className={`badge ${sale.duePaisa > 0 ? "badge-amber" : "badge-green"}`}>{sale.duePaisa > 0 ? "Unpaid" : "Paid"}</span></td>
                  </tr>
                ))}
                {recentSales.length === 0 ? <tr><td colSpan={5}><EmptyState label="No sales yet" /></td></tr> : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card" aria-labelledby="promises-title">
          <div className="panel-header"><h2 id="promises-title" className="section-title">Payment promises</h2><Link href="/collections/promises" className="link flex items-center gap-1 text-[12px]">View all <ArrowUpRight size={14} /></Link></div>
          <div className="divide-y divide-[#edf0ea] px-5">
            {promiseDue.map((promise) => (
              <div key={promise.id} className="flex items-center gap-3 py-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--warning-soft)] text-[var(--warning)]"><Clock3 size={15} /></span>
                <div className="min-w-0 flex-1"><div className="truncate text-[12px] font-medium">{clientNames.get(promise.clientId) ?? `Client #${promise.clientId}`}</div><div className="mt-0.5 text-[10px] text-[var(--muted)]">Due {promise.dueAt.toISOString().slice(0, 10)}</div></div>
                <span className="text-[12px] font-semibold">{fmtPaisa(promise.amountPaisa)}</span>
              </div>
            ))}
            {promiseDue.length === 0 ? <EmptyState label="No payment promises due this week" /> : null}
          </div>
        </section>

        <section className="card" aria-labelledby="tasks-title">
          <div className="panel-header"><h2 id="tasks-title" className="section-title">Tasker board</h2><Link href="/tasker" className="link flex items-center gap-1 text-[12px]">Open board <ArrowUpRight size={14} /></Link></div>
          <div className="divide-y divide-[#edf0ea] px-5">
            {taskerOpen.map((task) => (
              <div key={task.id} className="flex items-center gap-3 py-3.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand)]" />
                <div className="min-w-0 flex-1"><div className="truncate text-[12px] font-medium">{task.title}</div><div className="mt-0.5 text-[10px] text-[var(--muted)]">{task.taskNo} · {task.assignee || "Unassigned"}</div></div>
                <span className={`badge badge-${statusTone(task.status)}`}>{task.status.toLowerCase()}</span>
              </div>
            ))}
            {taskerOpen.length === 0 ? <EmptyState label="All caught up — no open tasks" /> : null}
          </div>
        </section>
      </div>

      <section className="card" aria-labelledby="receiving-title">
        <div className="panel-header"><div><h2 id="receiving-title" className="section-title">Recent receiving</h2><p className="mt-1 text-[11px] text-[var(--muted)]">Latest goods received into inventory</p></div><Link href="/grn" className="link flex items-center gap-1 text-[12px]">All GRNs <ArrowUpRight size={14} /></Link></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>GRN</th><th>Date</th><th>Invoice</th><th className="num">Stock value</th><th className="num">Expensed</th></tr></thead>
            <tbody>
              {recentGrns.map((grn) => (
                <tr key={grn.id}>
                  <td><Link href={`/grn/${grn.id}`} className="link font-mono text-[11px]">{grn.grnNo}</Link></td>
                  <td className="whitespace-nowrap text-[12px]">{grn.date.toISOString().slice(0, 10)}</td>
                  <td className="text-[var(--muted)]">{grn.invoiceNo || "—"}</td>
                  <td className="num font-semibold">{fmtPaisa(grn.totalPaisa)}</td>
                  <td className="num text-[var(--muted)]">{fmtPaisa(grn.expensePaisa)}</td>
                </tr>
              ))}
              {recentGrns.length === 0 ? <tr><td colSpan={5}><EmptyState label="No goods received yet" /></td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function MetricCard({ label, value, note, icon: Icon, href, tone = "neutral" }: {
  label: string; value: string; note: string; icon: typeof Banknote; href: string; tone?: "neutral" | "amber" | "red" | "green";
}) {
  const toneClass = tone === "amber" ? "bg-[var(--warning-soft)] text-[var(--warning)]" : tone === "red" ? "bg-[var(--danger-soft)] text-[var(--danger)]" : tone === "green" ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "bg-[var(--surface-sunken)] text-[var(--muted)]";
  return (
    <Link href={href} className="card group p-5 transition-colors hover:border-[#b7c9bd] hover:bg-[#fcfdfb]">
      <div className="flex items-center justify-between gap-3"><span className="kpi-label">{label}</span><span className={`flex h-8 w-8 items-center justify-center rounded-lg ${toneClass}`}><Icon size={16} strokeWidth={1.8} /></span></div>
      <div className="kpi-value mt-3">{value}</div>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--muted)]"><span className="truncate">{note}</span><ArrowUpRight size={12} className="ml-auto shrink-0 text-[var(--faint)] transition-colors group-hover:text-[var(--brand)]" /></div>
    </Link>
  );
}

function PulseStat({ label, value, note, positive }: { label: string; value: string; note: string; positive?: boolean }) {
  return <div className="flex flex-col justify-center"><div className="text-[10px] font-medium text-[var(--muted)]">{label}</div><div className={`mt-1 text-[15px] font-semibold tracking-tight ${positive ? "text-[var(--brand)]" : ""}`}>{value}</div><div className="mt-0.5 text-[9px] text-[var(--faint)]">{note}</div></div>;
}

function QuickRow({ href, label, value, icon: Icon }: { href: string; label: string; value: number; icon: typeof ReceiptText }) {
  return <Link href={href} className="group flex items-center gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-[var(--surface-subtle)]"><Icon size={15} className="text-[var(--muted)]" /><span className="flex-1 text-[12px] font-medium">{label}</span><span className="flex min-w-6 items-center justify-center rounded-md bg-[var(--surface-sunken)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--muted)] group-hover:bg-white">{value}</span><ArrowRight size={12} className="text-[var(--faint)]" /></Link>;
}

function EmptyState({ label }: { label: string }) { return <div className="py-8 text-center text-[12px] text-[var(--muted)]">{label}</div>; }

function statusTone(status: string) {
  if (status === "DELIVERED") return "green";
  if (status === "DISPATCHED") return "blue";
  if (status === "LOADED") return "amber";
  if (status === "NOTED") return "gray";
  return "gray";
}
