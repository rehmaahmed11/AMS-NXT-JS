import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { money, fmtPaisa } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { accountBalance, clientBalance, supplierBalance } from "@/lib/ledger";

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

  const [
    cashAccounts,
    salesToday,
    salesMonth,
    grnsMonth,
    pendingBills,
    openBookings,
    promiseDue,
    taskerOpen,
    stockMoves,
    materials,
    recentSales,
    recentGrns,
  ] = await Promise.all([
    prisma.account.findMany({ where: { isActive: true } }),
    prisma.directSale.aggregate({
      where: { isVoid: false, date: { gte: today } },
      _sum: { totalPaisa: true },
      _count: true,
    }),
    prisma.directSale.aggregate({
      where: { isVoid: false, date: { gte: monthStart } },
      _sum: { totalPaisa: true, costPaisa: true },
      _count: true,
    }),
    prisma.grn.aggregate({
      where: { isVoid: false, date: { gte: monthStart } },
      _sum: { totalPaisa: true },
      _count: true,
    }),
    prisma.pendingBill.count({ where: { status: "PENDING" } }),
    prisma.booking.findMany({ where: { status: { in: ["OPEN", "PARTIAL"] } } }),
    prisma.paymentPromise.findMany({
      where: { status: "OPEN", dueAt: { lte: new Date(today.getTime() + 7 * 864e5) } },
      orderBy: { dueAt: "asc" },
      take: 5,
    }),
    prisma.taskerTask.findMany({
      where: { status: { notIn: ["DELIVERED"] }, cancelledAt: null },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.stockMovement.findMany({
      select: { materialId: true, unit: true, qtyMicro: true },
    }),
    prisma.material.findMany({ where: { isActive: true } }),
    prisma.directSale.findMany({
      where: { isVoid: false },
      orderBy: { date: "desc" },
      take: 6,
    }),
    prisma.grn.findMany({ where: { isVoid: false }, orderBy: { date: "desc" }, take: 5 }),
  ]);

  // money on hand
  let cashTotal = 0;
  let bankTotal = 0;
  for (const a of cashAccounts) {
    const bal = await accountBalance(prisma as never, a.id);
    if (a.kind === "CASH") cashTotal += bal;
    else bankTotal += bal;
  }

  // receivables / payables are computed per party so openings are honoured
  const clients = await prisma.client.findMany({ where: { isActive: true }, select: { id: true } });
  let receivable = 0;
  for (const c of clients) receivable += Math.max(0, await clientBalance(c.id));
  const suppliers = await prisma.supplier.findMany({ where: { isActive: true }, select: { id: true } });
  let payable = 0;
  for (const s of suppliers) payable += Math.max(0, await supplierBalance(s.id));

  // stock by unit
  const byUnit = new Map<string, number>();
  for (const m of stockMoves) {
    const k = m.unit;
    byUnit.set(k, (byUnit.get(k) ?? 0) + m.qtyMicro);
  }

  const nameOf = new Map(materials.map((m) => [m.id, m]));
  const stockRows: { name: string; unit: string; qty: number; id: number }[] = [];
  const perMaterial = new Map<string, { id: number; unit: string; qty: number }>();
  for (const m of stockMoves) {
    const k = `${m.materialId}:${m.unit}`;
    const cur = perMaterial.get(k) ?? { id: m.materialId, unit: m.unit, qty: 0 };
    cur.qty += m.qtyMicro;
    perMaterial.set(k, cur);
  }
  for (const v of perMaterial.values()) {
    const mat = nameOf.get(v.id);
    if (mat && Math.abs(v.qty) > 0)
      stockRows.push({ name: mat.name, unit: v.unit, qty: v.qty, id: v.id });
  }
  stockRows.sort((a, b) => a.name.localeCompare(b.name));

  const grossProfit = (salesMonth._sum.totalPaisa ?? 0) - (salesMonth._sum.costPaisa ?? 0);
  const bookingOpenValue = openBookings.reduce(
    (a, b) => a + (b.totalPaisa - b.advancePaisa - b.deliveredPaisa),
    0
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Good day, {u.fullName.split(" ")[0]}</h1>
          <p className="text-sm text-[#6f6a62]">
            {new Date().toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/sales/new" className="btn-primary">
            + New Sale
          </Link>
          <Link href="/grn/new" className="btn-ghost">
            + Receive GRN
          </Link>
        </div>
      </div>

      {/* money + position */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="kpi">
          <div className="kpi-label">Cash on hand</div>
          <div className="kpi-value">{money(cashTotal)}</div>
          <div className="kpi-sub">Bank {money(bankTotal)}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Receivable from clients</div>
          <div className="kpi-value text-[#8a5a10]">{money(receivable)}</div>
          <div className="kpi-sub">{clients.length} active clients</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Payable to suppliers</div>
          <div className="kpi-value text-[#a3231a]">{money(payable)}</div>
          <div className="kpi-sub">{suppliers.length} suppliers</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Booking advances held</div>
          <div className="kpi-value">{money(openBookings.reduce((a, b) => a + b.advancePaisa, 0))}</div>
          <div className="kpi-sub">Not revenue — {money(bookingOpenValue)} undelivered</div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="kpi">
          <div className="kpi-label">Sales today</div>
          <div className="kpi-value">{money(salesToday._sum.totalPaisa ?? 0)}</div>
          <div className="kpi-sub">{salesToday._count} bill(s)</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Sales this month</div>
          <div className="kpi-value">{money(salesMonth._sum.totalPaisa ?? 0)}</div>
          <div className="kpi-sub">{salesMonth._count} bills</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Gross profit (month)</div>
          <div className="kpi-value text-[#1f6b33]">{money(grossProfit)}</div>
          <div className="kpi-sub">FIFO landed cost basis</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Purchases (month)</div>
          <div className="kpi-value">{money(grnsMonth._sum.totalPaisa ?? 0)}</div>
          <div className="kpi-sub">{grnsMonth._count} GRNs</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* stock */}
        <div className="card lg:col-span-1">
          <div className="flex items-center justify-between border-b border-[#e5e2db] px-4 py-3">
            <h2 className="section-title">Stock on hand</h2>
            <Link href="/stock" className="text-[12px] font-semibold text-[#bf4726]">
              All →
            </Link>
          </div>
          <div className="divide-y divide-[#f0eee9]">
            {stockRows.slice(0, 7).map((r) => (
              <div key={`${r.id}:${r.unit}`} className="flex items-center justify-between px-4 py-2">
                <span className="truncate pr-3 text-[13px]">{r.name}</span>
                <span
                  className={`shrink-0 text-[13px] font-semibold tabular-nums ${
                    r.qty < 0 ? "text-[#a3231a]" : ""
                  }`}
                >
                  {fmtMicro(r.qty, r.unit)}
                </span>
              </div>
            ))}
            {stockRows.length === 0 ? <div className="empty">No stock yet</div> : null}
          </div>
          <div className="border-t border-[#f0eee9] px-4 py-2 text-[11px] text-[#8a857d]">
            Units kept separate · {[...byUnit.keys()].join(" · ")}
          </div>
        </div>

        {/* recent sales */}
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-[#e5e2db] px-4 py-3">
            <h2 className="section-title">Recent sales</h2>
            <Link href="/sales" className="text-[12px] font-semibold text-[#bf4726]">
              Register →
            </Link>
          </div>
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Client</th>
                  <th className="num">Total</th>
                  <th className="num">Due</th>
                  <th>Type</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.map((s) => (
                  <tr key={s.id}>
                    <td className="font-mono text-[12px]">
                      <Link href={`/sales/${s.id}`} className="link">
                        {s.billNo}
                      </Link>
                    </td>
                    <td className="max-w-[180px] truncate">{s.clientName || "—"}</td>
                    <td className="num">{fmtPaisa(s.totalPaisa)}</td>
                    <td className="num">
                      {s.duePaisa > 0 ? (
                        <span className="font-semibold text-[#a3231a]">{fmtPaisa(s.duePaisa)}</span>
                      ) : (
                        <span className="text-[#8a857d]">0.00</span>
                      )}
                    </td>
                    <td>
                      <span className="badge-gray">{s.category.replace("_", " ")}</span>
                    </td>
                  </tr>
                ))}
                {recentSales.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="empty">No sales yet</div>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* tasker */}
        <div className="card">
          <div className="flex items-center justify-between border-b border-[#e5e2db] px-4 py-3">
            <h2 className="section-title">Tasker board</h2>
            <Link href="/tasker" className="text-[12px] font-semibold text-[#bf4726]">
              Open →
            </Link>
          </div>
          <div className="divide-y divide-[#f0eee9]">
            {taskerOpen.map((t) => (
              <div key={t.id} className="px-4 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium">{t.title}</span>
                  <span className={`badge-${statusTone(t.status)}`}>{t.status}</span>
                </div>
                <div className="text-[11px] text-[#8a857d]">
                  {t.taskNo} · {t.assignee || "unassigned"}
                </div>
              </div>
            ))}
            {taskerOpen.length === 0 ? <div className="empty">Nothing open</div> : null}
          </div>
        </div>

        {/* promises */}
        <div className="card">
          <div className="flex items-center justify-between border-b border-[#e5e2db] px-4 py-3">
            <h2 className="section-title">Promises due soon</h2>
            <Link href="/collections/promises" className="text-[12px] font-semibold text-[#bf4726]">
              All →
            </Link>
          </div>
          <div className="divide-y divide-[#f0eee9]">
            {promiseDue.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-2">
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium">
                    {clients.find((c) => c.id === p.clientId) ? `Client #${p.clientId}` : `Client #${p.clientId}`}
                  </div>
                  <div className="text-[11px] text-[#8a857d]">
                    due {p.dueAt.toISOString().slice(0, 10)}
                  </div>
                </div>
                <span className="shrink-0 text-[13px] font-semibold">{fmtPaisa(p.amountPaisa)}</span>
              </div>
            ))}
            {promiseDue.length === 0 ? <div className="empty">No promises due</div> : null}
          </div>
        </div>

        {/* quick links */}
        <div className="card">
          <div className="border-b border-[#e5e2db] px-4 py-3">
            <h2 className="section-title">Needs attention</h2>
          </div>
          <div className="space-y-1 p-3">
            <QuickRow href="/bills" label="Bills awaiting print" value={pendingBills} />
            <QuickRow href="/bookings" label="Open bookings" value={openBookings.length} />
            <QuickRow
              href="/grn/payables"
              label="Supplier payables"
              value={suppliers.length}
            />
            <QuickRow href="/collections/receivables" label="Clients owing money" value={clients.length} />
          </div>
        </div>
      </div>

      {/* recent grns */}
      <div className="card">
        <div className="flex items-center justify-between border-b border-[#e5e2db] px-4 py-3">
          <h2 className="section-title">Recent receiving</h2>
          <Link href="/grn" className="text-[12px] font-semibold text-[#bf4726]">
            All GRNs →
          </Link>
        </div>
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr>
                <th>GRN</th>
                <th>Date</th>
                <th className="num">Stock value</th>
                <th className="num">Expensed</th>
                <th>Invoice</th>
              </tr>
            </thead>
            <tbody>
              {recentGrns.map((g) => (
                <tr key={g.id}>
                  <td className="font-mono text-[12px]">
                    <Link href={`/grn/${g.id}`} className="link">
                      {g.grnNo}
                    </Link>
                  </td>
                  <td>{g.date.toISOString().slice(0, 10)}</td>
                  <td className="num">{fmtPaisa(g.totalPaisa)}</td>
                  <td className="num">{fmtPaisa(g.expensePaisa)}</td>
                  <td className="text-[#6f6a62]">{g.invoiceNo || "—"}</td>
                </tr>
              ))}
              {recentGrns.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="empty">No GRNs yet</div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function QuickRow({ href, label, value }: { href: string; label: string; value: number }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-md px-2 py-2 text-[13px] hover:bg-[#f4f2ee]"
    >
      <span>{label}</span>
      <span className="rounded-full bg-[#f0eeea] px-2 py-0.5 text-[11px] font-semibold tabular-nums">
        {value}
      </span>
    </Link>
  );
}

function statusTone(s: string) {
  if (s === "DELIVERED") return "green";
  if (s === "DISPATCHED") return "blue";
  if (s === "LOADED") return "amber";
  if (s === "NOTED") return "brick";
  return "gray";
}
