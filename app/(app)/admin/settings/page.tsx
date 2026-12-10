import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { saveSettings } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const me = await pageUser("governance");
  const s = await prisma.settings.findUnique({ where: { id: 1 } });
  const isAdmin = me.role === "ADMIN" || me.role === "ROOT";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Company settings</h1>
          <p className="text-[13px] text-[var(--muted)]">These print on every bill and QR link</p>
        </div>
        <Link href="/admin/users" className="btn-ghost">← Users</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      {!isAdmin ? <div className="error-box">Administrators only.</div> : null}

      <form action={saveSettings} className="card card-pad grid gap-4 sm:grid-cols-2">
      <CsrfInput />
        <Field label="Company name *" className="sm:col-span-2"><input name="companyName" className="input" defaultValue={s?.companyName} required /></Field>
        <Field label="Tagline" className="sm:col-span-2"><input name="tagline" className="input" defaultValue={s?.tagline} /></Field>
        <Field label="Address" className="sm:col-span-2"><input name="address" className="input" defaultValue={s?.address} /></Field>
        <Field label="Phone"><input name="phone" className="input" defaultValue={s?.phone} /></Field>
        <Field label="Second phone"><input name="phone2" className="input" defaultValue={s?.phone2} /></Field>
        <Field label="NTN"><input name="ntn" className="input" defaultValue={s?.ntn} /></Field>
        <Field label="Public QR base URL" hint="Used inside bill QR codes, e.g. http://192.168.1.10:3000">
          <input name="qrPublicBase" className="input" defaultValue={s?.qrPublicBase} placeholder="http://localhost:3000" />
        </Field>
        <Field label="Bill terms / footer text" className="sm:col-span-2">
          <textarea name="billTermsText" className="textarea" rows={3} defaultValue={s?.billTermsText} />
        </Field>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="showUrduBill" defaultChecked={s?.showUrduBill ?? true} className="h-4 w-4" /> Offer the Urdu bill
        </label>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="allowNegativeStock" defaultChecked={s?.allowNegativeStock ?? false} className="h-4 w-4" /> Allow selling below zero stock
        </label>
        <div className="rounded-lg bg-[var(--surface-subtle)] p-3 text-[11px] text-[var(--muted)] sm:col-span-2">
          Negative stock hides a real problem. Leave it off and receive goods before selling them —
          the counter will tell you exactly what is short.
        </div>
        <div className="flex justify-end sm:col-span-2">
          <SubmitButton>Save settings</SubmitButton>
        </div>
      </form>
    </div>
  );
}
