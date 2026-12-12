import Link from "next/link";
import { Plus, Truck } from "lucide-react";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { fmtMicro } from "@/lib/units";
import { Banner, Tabs, Field, SubmitButton } from "@/components/ui";
import LineEditor from "@/components/LineEditor";
import CsrfInput from "@/components/CsrfInput";
import { createDelivery, setDeliveryStatus } from "./actions";
import { saveDriverRent, voidDriverRent } from "../delivery-persons/actions";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = { PENDING: "Pending", DISPATCHED: "In transit", DELIVERED: "Delivered" };
const STATUS_TONE: Record<string, string> = { PENDING: "amber", DISPATCHED: "blue", DELIVERED: "green" };
const TAB_STATUS: Record<string, string | null> = { board: null, pending: "PENDING", dispatched: "DISPATCHED", delivered: "DELIVERED" };

type Step = { act: string; to: string; label: string; className: string };
const STEPS: Record<string, Step[]> = {
  PENDING: [{ act: "dispatch", to: "DISPATCHED", label: "Mark dispatched", className: "btn-ghost btn-sm" }],
  DISPATCHED: [
    { act: "reopen", to: "PENDING", label: "Reopen", className: "btn-ghost btn-sm" },
    { act: "deliver", to: "DELIVERED", label: "Mark delivered", className: "btn-primary btn-sm" },
  ],
  DELIVERED: [],
};

export default async function DeliveriesPage({
  searchParams,
}: {
  searchParams: { ok?: string; error?: string; tab?: string; new?: string };
}) {
  await pageUser("sales");
  const tab = searchParams.tab || "board";
  const showNew = searchParams.new === "1";

  const [deliveries, drivers, clients, materials, recentSales, rents, rentTotals, statusCounts] = await Promise.all([
    prisma.delivery.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 300, include: { items: true } }),
    prisma.deliveryPerson.findMany({ orderBy: { name: "asc" } }),
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.material.findMany({ where: { isActive: true, isService: false }, orderBy: { name: "asc" } }),
    prisma.directSale.findMany({
      where: { isVoid: false },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: 20,
      select: { id: true, billNo: true, date: true, totalPaisa: true, clientName: true },
    }),
    prisma.deliveryRent.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 50 }),
    prisma.deliveryRent.aggregate({ where: { isVoid: false }, _sum: { rentPaisa: true, hirePaisa: true }, _count: true }),
    prisma.delivery.groupBy({ by: ["status"], _count: true }),
  ]);

  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  const driverById = new Map(drivers.map((d) => [d.id, d]));
  const materialName = new Map(materials.map((m) => [m.id, m.name]));

  const counts = new Map(statusCounts.map((g) => [g.status, g._count]));
  const statusFilter = Object.prototype.hasOwnProperty.call(TAB_STATUS, tab) ? TAB_STATUS[tab] : null;
  const view = statusFilter ? deliveries.filter((d) => d.status === statusFilter) : deliveries;
  const freightInView = view.reduce((a, d) => a + d.freightPaisa, 0);

  const isRent = tab === "rent";
  const activeRent = rentTotals._sum.rentPaisa ?? 0;
  const activeHire = rentTotals._sum.hirePaisa ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--brand)]"><Truck size={12} /> Dispatch workspace</div>
          <h1 className="page-title">Deliveries &amp; Rent</h1>
          <p className="page-subtitle">
            {deliveries.length} dispatches on the board · {counts.get("PENDING") ?? 0} pending · {counts.get("DISPATCHED") ?? 0} in transit
          </p>
        </div>
        {showNew ? null : <Link href="/deliveries?new=1" className="btn-primary"><Plus size={15} /> New delivery</Link>}
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      {isRent ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="kpi"><div className="kpi-label">Active trip rent</div><div className="kpi-value">{money(activeRent)}</div></div>
          <div className="kpi"><div className="kpi-label">Hire charged to clients</div><div className="kpi-value">{money(activeHire)}</div></div>
          <div className="kpi"><div className="kpi-label">Trips recorded</div><div className="kpi-value">{rentTotals._count}</div></div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="kpi"><div className="kpi-label">Pending</div><div className="kpi-value">{counts.get("PENDING") ?? 0}</div></div>
          <div className="kpi"><div className="kpi-label">In transit</div><div className="kpi-value">{counts.get("DISPATCHED") ?? 0}</div></div>
          <div className="kpi"><div className="kpi-label">Delivered</div><div className="kpi-value">{counts.get("DELIVERED") ?? 0}</div></div>
          <div className="kpi"><div className="kpi-label">Freight in view</div><div className="kpi-value">{money(freightInView)}</div></div>
        </div>
      )}

      {showNew ? (
        <form action={createDelivery} className="card card-pad space-y-4">
          <CsrfInput />
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">New delivery</h2>
            <Link href="/deliveries" className="btn-ghost btn-sm">Cancel</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Date *">
              <input type="date" name="date" className="input" required defaultValue={dateInput(new Date())} />
            </Field>
            <Field label="Client">
              <select name="clientId" className="select" defaultValue="">
                <option value="">— none —</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Against sale (optional)" hint="Links this dispatch to a bill.">
              <select name="saleId" className="select" defaultValue="">
                <option value="">— none —</option>
                {recentSales.map((s) => (
                  <option key={s.id} value={s.id}>{s.billNo} · {dateLabel(s.date)} · {money(s.totalPaisa)}</option>
                ))}
              </select>
            </Field>
            <Field label="Driver">
              <select name="deliveryPersonId" className="select" defaultValue="">
                <option value="">— none —</option>
                {drivers.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
            <Field label="Vehicle no.">
              <input name="vehicleNo" className="input" placeholder="e.g. LES-4471" />
            </Field>
            <Field label="Freight charged (Rs)">
              <input name="freight" className="input num" inputMode="decimal" placeholder="0.00" />
            </Field>
          </div>
          <Field label="Notes">
            <textarea name="notes" className="textarea" rows={2} placeholder="optional — site, timing, unloading notes" />
          </Field>
          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[.08em] text-[var(--muted)]">Items to dispatch</div>
            <LineEditor
              materials={materials.map((m) => ({
                id: m.id,
                name: m.name,
                unit: m.unit,
                ratePaisa: m.defaultRatePaisa,
                isBagConvertible: m.isBagConvertible,
                kgPerBag: m.kgPerBag,
              }))}
              showStock={false}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] text-[var(--muted)]">Saved as <strong>pending</strong> — mark it dispatched once the vehicle loads.</p>
            <SubmitButton>Create delivery</SubmitButton>
          </div>
        </form>
      ) : null}

      <Tabs
        base="/deliveries"
        active={tab}
        tabs={[
          { key: "board", label: "Dispatch board", count: deliveries.length },
          { key: "pending", label: "Pending", count: counts.get("PENDING") ?? 0 },
          { key: "dispatched", label: "In transit", count: counts.get("DISPATCHED") ?? 0 },
          { key: "delivered", label: "Delivered", count: counts.get("DELIVERED") ?? 0 },
          { key: "rent", label: "Driver rent", count: rentTotals._count },
        ]}
      />

      {isRent ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="card overflow-hidden">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Recent trip rent</h2></div>
            <div className="scroll-x">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th><th>Driver</th><th>Client</th>
                    <th className="num">Hire</th><th className="num">Rent</th>
                    <th>Status</th><th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rents.map((r) => {
                    const driver = driverById.get(r.deliveryPersonId);
                    return (
                      <tr key={r.id}>
                        <td className="text-[12px]">{dateLabel(r.date)}</td>
                        <td className="text-[13px]">
                          <Link href={`/delivery-persons?edit=${r.deliveryPersonId}`} className="link">{driver?.name ?? `#${r.deliveryPersonId}`}</Link>
                        </td>
                        <td className="text-[12px]">{r.clientId ? (clientName.get(r.clientId) ?? "—") : "—"}</td>
                        <td className="num text-[12px]">{money(r.hirePaisa)}</td>
                        <td className="num text-[13px] font-semibold">{money(r.rentPaisa)}</td>
                        <td>{r.isVoid ? <span className="badge-red">Void</span> : <span className="badge-green">Active</span>}</td>
                        <td className="text-right">
                          {r.isVoid ? null : (
                            <form action={voidDriverRent} className="inline">
                              <CsrfInput />
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="next" value="/deliveries?tab=rent" />
                              <SubmitButton className="btn-ghost btn-sm" pendingText="Voiding…">Void</SubmitButton>
                            </form>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {rents.length === 0 ? (
                    <tr><td colSpan={7}><div className="empty">No trip rent recorded yet — use the form to add the first trip.</div></td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <form action={saveDriverRent} className="card card-pad space-y-3 self-start">
            <CsrfInput />
            <input type="hidden" name="next" value="/deliveries?tab=rent" />
            <h2 className="section-title">Record trip rent</h2>
            <Field label="Driver *">
              <select name="deliveryPersonId" className="select" required defaultValue="">
                <option value="">— pick —</option>
                {drivers.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
            <Field label="Date"><input type="date" name="date" className="input" defaultValue={dateInput(new Date())} /></Field>
            <Field label="Rent owed (Rs) *"><input name="rent" className="input num" inputMode="decimal" required /></Field>
            <Field label="Hire charged to client (Rs)"><input name="hire" className="input num" inputMode="decimal" /></Field>
            <Field label="Client">
              <select name="clientId" className="select" defaultValue="">
                <option value="">— none —</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Notes"><textarea name="notes" className="textarea" rows={2} placeholder="optional" /></Field>
            <div className="flex items-center justify-between gap-3">
              <Link href="/delivery-persons" className="text-[12px] link">Settlements →</Link>
              <SubmitButton>Record rent</SubmitButton>
            </div>
          </form>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>Delivery</th><th>Date</th><th>Client / Sale</th><th>Items</th>
                  <th>Driver</th><th className="num">Freight</th><th>Status</th><th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {view.map((d) => {
                  const driver = d.deliveryPersonId ? driverById.get(d.deliveryPersonId) : undefined;
                  const vehicle = d.vehicleNo || driver?.vehicleNo || "";
                  const summary = d.items.slice(0, 2).map((i) => `${fmtMicro(i.qtyMicro, i.unit)} ${materialName.get(i.materialId) ?? `#${i.materialId}`}`).join(", ");
                  const extra = d.items.length - Math.min(2, d.items.length);
                  return (
                    <tr key={d.id}>
                      <td className="font-mono text-[12px]">{d.deliveryNo}</td>
                      <td className="text-[12px]">{dateLabel(d.date)}</td>
                      <td className="text-[13px]">
                        {d.clientId ? <Link href={`/clients/${d.clientId}`} className="link">{clientName.get(d.clientId) ?? `#${d.clientId}`}</Link> : <span className="text-[var(--muted)]">—</span>}
                        {d.saleId ? <> · <Link href={`/sales/${d.saleId}`} className="link font-mono text-[12px]">bill</Link></> : null}
                      </td>
                      <td className="max-w-[260px] truncate text-[12px]" title={d.items.map((i) => `${fmtMicro(i.qtyMicro, i.unit)} ${materialName.get(i.materialId) ?? ""}`).join(", ")}>
                        {d.items.length ? summary : <span className="text-[var(--muted)]">—</span>}
                        {extra > 0 ? <span className="text-[var(--muted)]"> +{extra} more</span> : null}
                      </td>
                      <td className="text-[12px]">
                        {driver ? <Link href={`/delivery-persons?edit=${driver.id}`} className="link">{driver.name}</Link> : <span className="text-[var(--muted)]">—</span>}
                        {vehicle ? <div className="text-[11px] text-[var(--muted)]">{vehicle}</div> : null}
                      </td>
                      <td className="num text-[12px]">{money(d.freightPaisa)}</td>
                      <td><span className={`badge-${STATUS_TONE[d.status] ?? "amber"}`}>{STATUS_LABEL[d.status] ?? d.status}</span></td>
                      <td className="text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {(STEPS[d.status] ?? []).map((s) => (
                            <form key={s.act} action={setDeliveryStatus} className="inline">
                              <CsrfInput />
                              <input type="hidden" name="id" value={d.id} />
                              <input type="hidden" name="act" value={s.act} />
                              <SubmitButton className={s.className} pendingText="Saving…">{s.label}</SubmitButton>
                            </form>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {view.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty">
                        {statusFilter ? `No ${STATUS_LABEL[statusFilter]?.toLowerCase() ?? ""} deliveries right now.` : "No deliveries yet — create the first dispatch."}
                        {statusFilter ? null : <Link href="/deliveries?new=1" className="btn-primary btn-sm mt-1"><Plus size={14} /> New delivery</Link>}
                      </div>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
