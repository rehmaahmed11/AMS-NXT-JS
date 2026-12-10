"use client";
import { Field, SubmitButton } from "@/components/ui";

import CsrfInput from "@/components/CsrfInput";
export default function SupplierForm({
  action, today, initial,
}: {
  action: (fd: FormData) => void | Promise<void>;
  today: string;
  initial?: Record<string, unknown>;
}) {
  const i = (initial ?? {}) as Record<string, string | number | boolean | null | undefined>;
  return (
    <form action={action} className="card card-pad space-y-4">
      <CsrfInput />
      {i.id ? <input type="hidden" name="id" value={String(i.id)} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Supplier name *" className="sm:col-span-2">
          <input name="name" className="input" defaultValue={String(i.name ?? "")} required autoFocus />
        </Field>
        <Field label="Phone"><input name="phone" className="input" defaultValue={String(i.phone ?? "")} /></Field>
        <Field label="Address"><input name="address" className="input" defaultValue={String(i.address ?? "")} /></Field>
        <Field label="Opening payable (Rs)" hint="Positive = you owe the supplier">
          <input name="openingBalance" className="input num" inputMode="decimal" defaultValue={String(i.openingBalance ?? "")} placeholder="0.00" />
        </Field>
        <Field label="Opening balance date">
          <input type="date" name="openingBalanceDate" className="input" defaultValue={String(i.openingBalanceDate ?? today)} />
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <textarea name="notes" className="textarea" rows={2} defaultValue={String(i.notes ?? "")} />
        </Field>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="isActive" defaultChecked={i.isActive !== false} className="h-4 w-4" /> Active
        </label>
      </div>
      <div className="flex justify-end border-t border-[var(--surface-sunken)] pt-3"><SubmitButton>Save supplier</SubmitButton></div>
    </form>
  );
}
