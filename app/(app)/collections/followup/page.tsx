import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { createFollowupTab, addFollowupNote, deleteFollowupNote } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function FollowupPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; tab?: string } }) {
  const user = await pageUser("collections");

  const [tabs, clients, reminders] = await Promise.all([
    prisma.clientFollowupTab.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.followUpReminder.findMany({ where: { status: "OPEN" }, orderBy: { dueAt: "asc" }, take: 10 }),
  ]);

  // enforce the private-tab allowlist on read
  const visibleTabs = tabs.filter((t) => {
    if (!t.isPrivate) return true;
    if (user.role === "ROOT") return true;
    const allow = JSON.parse(t.allowlist || "[]") as string[];
    return allow.includes(user.username);
  });
  const requestedTabId = Number(searchParams.tab || 0);
  const activeTab = visibleTabs.find((t) => t.id === requestedTabId);
  const inaccessibleTab = Boolean(requestedTabId && !activeTab);
  const activeTabId = activeTab?.id ?? (requestedTabId ? -1 : (visibleTabs[0]?.id ?? -1));

  const notes = await prisma.clientFollowupNote.findMany({
    where: { tabId: activeTabId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Client follow up</h1>
          <p className="text-[13px] text-[var(--muted)]">
            Private working notes. A completed note posts no sale and no payment.
          </p>
        </div>
        <Link href="/collections/receivables" className="btn-ghost">Receivables</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error || (inaccessibleTab ? "That follow-up tab does not exist or is not shared with you." : "")}</Banner>

      <div className="flex flex-wrap gap-1">
        {visibleTabs.map((t) => (
          <Link key={t.id} href={`/collections/followup?tab=${t.id}`} className={activeTabId === t.id ? "btn-dark btn-sm" : "btn-ghost btn-sm"}>
            {t.name}{t.isPrivate ? " 🔒" : ""}
          </Link>
        ))}
        <form action={createFollowupTab} className="ml-auto flex gap-1">
      <CsrfInput />
          <input name="name" className="input input-sm h-8 w-40 text-[12px]" placeholder="New tab" />
          <label className="flex items-center gap-1 text-[11px] text-[var(--muted)]">
            <input type="checkbox" name="isPrivate" className="h-3.5 w-3.5" defaultChecked /> private
          </label>
          <button className="btn-ghost btn-sm">Add</button>
        </form>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          <form action={addFollowupNote} className="card card-pad space-y-3">
      <CsrfInput />
            <h2 className="section-title">Add a note{activeTab ? ` · ${activeTab.name}` : ""}</h2>
            <input type="hidden" name="tabId" value={activeTabId || ""} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Client">
                <select name="clientId" className="select" defaultValue="">
                  <option value="">— not linked —</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Outcome"><input name="outcome" className="input" placeholder="Callback Friday, agreed rate…" /></Field>
            </div>
            <Field label="Note *"><textarea name="body" className="textarea" rows={3} required /></Field>
            <SubmitButton>Save note</SubmitButton>
          </form>

          <div className="space-y-2">
            {notes.map((n) => (
              <div key={n.id} className="card card-pad">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold">{n.clientName || "General note"}</div>
                    <div className="mt-1 whitespace-pre-wrap text-[13px] text-[#3a3631]">{n.body}</div>
                    {n.outcome ? <div className="mt-1 text-[12px] font-medium text-[var(--brand)]">→ {n.outcome}</div> : null}
                    <div className="mt-1 text-[11px] text-[var(--muted)]">{n.addedBy} · {dateLabel(n.createdAt)}</div>
                  </div>
                  <form action={deleteFollowupNote}>
      <CsrfInput />
                    <input type="hidden" name="id" value={n.id} />
                    <button className="text-[11px] text-[var(--faint)] hover:text-[var(--danger)]">delete</button>
                  </form>
                </div>
              </div>
            ))}
            {notes.length === 0 ? <div className="card empty">No notes in this tab yet</div> : null}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Reminders due</h2></div>
            <div className="divide-y divide-[var(--surface-sunken)]">
              {reminders.map((r) => (
                <div key={r.id} className="px-4 py-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium">{r.clientName || "General"}</span>
                    <span className={`text-[11px] ${r.dueAt < new Date() ? "font-semibold text-[var(--danger)]" : "text-[var(--muted)]"}`}>{dateLabel(r.dueAt)}</span>
                  </div>
                  <div className="text-[11px] text-[var(--muted)]">{r.note}</div>
                </div>
              ))}
              {reminders.length === 0 ? <div className="empty">No reminders</div> : null}
            </div>
          </div>

          <div className="card card-pad">
            <h2 className="section-title mb-2">Privacy reminder</h2>
            <p className="text-[12px] text-[var(--muted)]">
              A private tab is visible only to the usernames on its allowlist. Root can always
              see it. Sharing a tab is an operational decision, not a technical one.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
