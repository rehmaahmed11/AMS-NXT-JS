import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtMicro } from "@/lib/units";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { createTask, advanceTask, cancelTask, deleteTask } from "./actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

const COLUMNS = ["NEW", "NOTED", "LOADED", "DISPATCHED", "DELIVERED"] as const;
const NEXT: Record<string, string | null> = {
  NEW: "NOTED",
  NOTED: "LOADED",
  LOADED: "DISPATCHED",
  DISPATCHED: "DELIVERED",
  DELIVERED: null,
};
const NEXT_LABEL: Record<string, string> = {
  NOTED: "Mark noted",
  LOADED: "Mark loaded",
  DISPATCHED: "Mark dispatched",
  DELIVERED: "Mark delivered",
};

export default async function TaskerPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; show?: string } }) {
  const user = await pageUser("tasker");
  const show = searchParams.show || "board";
  const isAdmin = user.role === "ADMIN" || user.role === "ROOT";

  const [tasks, clients, materials, settings] = await Promise.all([
    prisma.taskerTask.findMany({
      where: show === "closed" ? { status: "DELIVERED" } : { cancelledAt: null },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      include: { items: true, events: { orderBy: { createdAt: "desc" }, take: 3 } },
    }),
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.material.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.taskerSetting.findUnique({ where: { id: 1 } }),
  ]);
  const cName = new Map(clients.map((c) => [c.id, c.name]));
  const mName = new Map(materials.map((m) => [m.id, m.name]));

  const byStatus = new Map<string, typeof tasks>();
  for (const t of tasks) {
    const arr = byStatus.get(t.status) ?? [];
    arr.push(t);
    byStatus.set(t.status, arr);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Tasker board</h1>
          <p className="text-[13px] text-[var(--muted)]">
            Dispatch tracking only — moving a card never posts a sale, stock or payment.
          </p>
        </div>
        <div className="flex gap-1">
          <Link href="/tasker" className={show === "board" ? "btn-dark btn-sm" : "btn-ghost btn-sm"}>Active board</Link>
          <Link href="/tasker?show=closed" className={show === "closed" ? "btn-dark btn-sm" : "btn-ghost btn-sm"}>Delivered</Link>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      {!isAdmin ? (
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-[12px] text-[var(--muted)]">
          Only administrators can create, cancel or delete tasks. You can still move cards along the board.
        </div>
      ) : null}

      {/* board */}
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        {COLUMNS.map((col) => {
          const list = byStatus.get(col) ?? [];
          return (
            <div key={col} className="rounded-xl bg-[#efede8] p-2">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">{col}</span>
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted)]">{list.length}</span>
              </div>
              <div className="space-y-2">
                {list.map((t) => {
                  const next = NEXT[t.status];
                  const overdue = t.deliveryDeadlineAt && t.deliveryDeadlineAt < new Date() && t.status !== "DELIVERED";
                  return (
                    <div key={t.id} className="rounded-lg border border-[var(--line)] bg-white p-2.5 shadow-sm">
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-[12px] font-semibold leading-tight">{t.title}</span>
                        {t.priority === "URGENT" ? <span className="badge-red">URG</span> :
                         t.priority === "HIGH" ? <span className="badge-amber">HIGH</span> : null}
                      </div>
                      <div className="mt-1 text-[10px] font-mono text-[var(--muted)]">{t.taskNo}</div>
                      {t.clientId ? <div className="mt-1 text-[11px] text-[#35443e]">{cName.get(t.clientId)}</div> : null}
                      {t.items.length ? (
                        <div className="mt-1 text-[11px] text-[var(--muted)]">
                          {t.items.map((i) => `${fmtMicro(i.qtyMicro, i.unit)} ${mName.get(i.materialId) ?? ""}`).join(", ")}
                        </div>
                      ) : null}
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-[var(--muted)]">
                        {t.assignee ? <span>{t.assignee}</span> : null}
                        {t.vehicleNo ? <span>· {t.vehicleNo}</span> : null}
                        {t.deliveryDeadlineAt ? (
                          <span className={overdue ? "font-semibold text-[var(--danger)]" : ""}>· due {dateLabel(t.deliveryDeadlineAt)}</span>
                        ) : null}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1">
                        {next ? (
                          <form action={advanceTask}>
      <CsrfInput />
                            <input type="hidden" name="id" value={t.id} />
                            <input type="hidden" name="to" value={next} />
                            <button className="btn-primary btn-sm">{NEXT_LABEL[next]}</button>
                          </form>
                        ) : null}
                        {next === "DISPATCHED" || t.status === "LOADED" ? (
                          <Link href={`/sales/new?taskId=${t.id}&clientId=${t.clientId ?? ""}`} className="btn-ghost btn-sm">
                            Open in sale
                          </Link>
                        ) : null}
                        {isAdmin && !t.cancelledAt ? (
                          <form action={cancelTask}>
      <CsrfInput />
                            <input type="hidden" name="id" value={t.id} />
                            <button className="btn-ghost btn-sm" formNoValidate>Cancel</button>
                          </form>
                        ) : null}
                      </div>
                      {t.events.length ? (
                        <div className="mt-1.5 border-t border-[var(--surface-sunken)] pt-1 text-[10px] text-[var(--faint)]">
                          {t.events[0].action} by {t.events[0].username} · {dateLabel(t.events[0].createdAt)}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {list.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--line-strong)] py-6 text-center text-[11px] text-[var(--faint)]">
                    empty
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {isAdmin ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <form action={createTask} className="card card-pad space-y-3">
      <CsrfInput />
            <h2 className="section-title">New task</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Title *" className="sm:col-span-2"><input name="title" className="input" required placeholder="Deliver 60 bags to Malik site" /></Field>
              <Field label="Client">
                <select name="clientId" className="select" defaultValue="">
                  <option value="">— none —</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Assignee"><input name="assignee" className="input" placeholder="Driver or staff" /></Field>
              <Field label="Material">
                <select name="materialId" className="select" defaultValue="">
                  <option value="">— none —</option>
                  {materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </Field>
              <Field label="Quantity">
                <div className="flex gap-2">
                  <input name="qty" className="input num" inputMode="decimal" placeholder="0" />
                  <select name="unit" className="select w-24" defaultValue="BAGS"><option>BAGS</option><option>KG</option><option>TONS</option><option>PCS</option></select>
                </div>
              </Field>
              <Field label="Priority">
                <select name="priority" className="select" defaultValue="NORMAL">
                  <option>LOW</option><option>NORMAL</option><option>HIGH</option><option>URGENT</option>
                </select>
              </Field>
              <Field label="Vehicle"><input name="vehicleNo" className="input" /></Field>
              <Field label="Note deadline"><input type="date" name="noteDeadlineAt" className="input" /></Field>
              <Field label="Delivery deadline"><input type="date" name="deliveryDeadlineAt" className="input" /></Field>
              <Field label="Description" className="sm:col-span-2"><textarea name="description" className="textarea" rows={2} /></Field>
            </div>
            <SubmitButton>Create task</SubmitButton>
          </form>

          <div className="card card-pad space-y-3">
            <h2 className="section-title">Board rules</h2>
            <ul className="space-y-1.5 text-[12px] text-[var(--muted)]">
              <li>• Order is fixed: NEW → NOTED → LOADED → DISPATCHED → DELIVERED.</li>
              <li>• Only admins create, cancel or delete cards.</li>
              <li>• <b>Open in sale</b> only pre-fills the sale screen and logs a tracking event.</li>
              <li>• Delivering a card is not a sale and not a receipt.</li>
              <li>• Deleted cards leave a cleanup record so the history is explainable.</li>
            </ul>
            {settings ? (
              <div className="rounded-lg bg-[var(--surface-subtle)] p-2 text-[11px] text-[var(--muted)]">
                Default note window {settings.defaultNoteHours}h · delivery window {settings.defaultDeliveryHours}h
              </div>
            ) : null}
            <Link href="/admin/data" className="btn-ghost btn-sm">Cleanup history</Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
