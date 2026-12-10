import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { MODULES, parsePerms } from "@/lib/perms";
import { dateLabel } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { saveUser, toggleUser, toggleReadOnly } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function UsersPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; edit?: string } }) {
  const me = await pageUser("governance");
  if (me.role !== "ADMIN" && me.role !== "ROOT") {
    return <div className="card empty p-8">Administrators only.</div>;
  }

  const users = await prisma.user.findMany({ orderBy: [{ role: "asc" }, { username: "asc" }] });
  const editing = searchParams.edit ? users.find((u) => u.id === Number(searchParams.edit)) : null;
  const editPerms = editing ? parsePerms(editing.perms) : {};

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Users &amp; permissions</h1>
          <p className="text-[13px] text-[var(--muted)]">{users.length} accounts · module-level read or write</p>
        </div>
        <Link href="/admin/settings" className="btn-ghost">Company settings</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="card">
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>User</th><th>Role</th><th className="hidden sm:table-cell">Modules</th><th>Status</th><th className="hidden md:table-cell">Last login</th><th /></tr></thead>
            <tbody>
              {users.map((u) => {
                const p = parsePerms(u.perms);
                const count = Object.keys(p).length;
                return (
                  <tr key={u.id}>
                    <td>
                      <div className="font-medium">{u.fullName}</div>
                      <div className="font-mono text-[11px] text-[var(--muted)]">{u.username}</div>
                    </td>
                    <td><span className={u.role === "ROOT" ? "badge-brick" : u.role === "ADMIN" ? "badge-blue" : "badge-gray"}>{u.role}</span></td>
                    <td className="hidden sm:table-cell text-[12px] text-[var(--muted)]">
                      {u.role === "USER" ? `${count} granted` : "all modules"}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {u.isActive ? <span className="badge-green">Active</span> : <span className="badge-red">Suspended</span>}
                        {u.isReadOnly ? <span className="badge-amber">Read-only</span> : null}
                      </div>
                    </td>
                    <td className="hidden md:table-cell text-[12px] text-[var(--muted)]">{u.lastLoginAt ? dateLabel(u.lastLoginAt) : "never"}</td>
                    <td className="text-right">
                      <div className="flex justify-end gap-1">
                        <Link href={`/admin/users?edit=${u.id}`} className="btn-ghost btn-sm">Edit</Link>
                        <form action={toggleReadOnly}>
      <CsrfInput /><input type="hidden" name="id" value={u.id} /><button className="btn-ghost btn-sm">{u.isReadOnly ? "Unlock" : "Lock"}</button></form>
                        <form action={toggleUser}>
      <CsrfInput /><input type="hidden" name="id" value={u.id} /><button className="btn-ghost btn-sm">{u.isActive ? "Suspend" : "Restore"}</button></form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <form action={saveUser} className="card card-pad space-y-4">
      <CsrfInput />
        <h2 className="section-title">{editing ? `Edit ${editing.username}` : "Add a user"}</h2>
        {editing ? <input type="hidden" name="id" value={editing.id} /> : null}

        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Full name *"><input name="fullName" className="input" defaultValue={editing?.fullName} required /></Field>
          <Field label="Username *">
            <input name="username" className="input" defaultValue={editing?.username} required readOnly={!!editing} />
          </Field>
          <Field label={editing ? "New password (optional)" : "Password *"}>
            <input name="password" type="password" className="input" minLength={editing ? 0 : 6} required={!editing} />
          </Field>
          <Field label="Role">
            <select name="role" className="select" defaultValue={editing?.role ?? "USER"}>
              <option value="USER">User</option>
              <option value="ADMIN">Admin</option>
              {me.role === "ROOT" ? <option value="ROOT">Root</option> : null}
            </select>
          </Field>
        </div>

        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" name="isActive" defaultChecked={editing ? editing.isActive : true} className="h-4 w-4" /> Active
          </label>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" name="isReadOnly" defaultChecked={editing?.isReadOnly} className="h-4 w-4" /> Read-only mode
          </label>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">Module permissions</span>
            <span className="text-[11px] text-[var(--muted)]">Admins and root always have full write access</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((m) => (
              <div key={m.key} className="rounded-lg border border-[var(--line)] px-2.5 py-2">
                <div className="text-[12px] font-medium">{m.label}</div>
                <select name={`perm_${m.key}`} defaultValue={editPerms[m.key] ?? "none"} className="select mt-1 h-8 py-0 text-[12px]">
                  <option value="none">No access</option>
                  <option value="read">Read only</option>
                  <option value="write">Read &amp; write</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--surface-sunken)] pt-3">
          {editing ? <Link href="/admin/users" className="btn-ghost">Cancel</Link> : null}
          <SubmitButton>{editing ? "Save user" : "Create user"}</SubmitButton>
        </div>
      </form>
    </div>
  );
}
