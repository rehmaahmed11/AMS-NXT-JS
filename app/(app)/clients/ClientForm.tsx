"use client";

import { Field, SubmitButton } from "@/components/ui";

import CsrfInput from "@/components/CsrfInput";
type Cat = { id: number; name: string };

export default function ClientForm({
  action,
  cats,
  today,
  initial,
}: {
  action: (fd: FormData) => void | Promise<void>;
  cats: Cat[];
  today: string;
  initial?: {
    id?: number;
    name?: string;
    phone?: string;
    phone2?: string;
    address?: string;
    notes?: string;
    categoryId?: number | null;
    openingBalance?: string;
    openingBalanceDate?: string;
    isActive?: boolean;
    isOpenKhata?: boolean;
  };
}) {
  const i = initial ?? {};
  return (
    <form action={action} className="card card-pad space-y-4">
      <CsrfInput />
      {i.id ? <input type="hidden" name="id" value={i.id} /> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Client name *" className="sm:col-span-2">
          <input name="name" className="input" defaultValue={i.name} required autoFocus />
        </Field>
        <Field label="Phone">
          <input name="phone" className="input" defaultValue={i.phone} placeholder="0300-1234567" />
        </Field>
        <Field label="Alternate phone">
          <input name="phone2" className="input" defaultValue={i.phone2} />
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <input name="address" className="input" defaultValue={i.address} />
        </Field>
        <Field label="Category">
          <select name="categoryId" className="select" defaultValue={i.categoryId ?? ""}>
            <option value="">— none —</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Opening balance (Rs)" hint="Positive = client owes you">
          <input
            name="openingBalance"
            className="input num"
            inputMode="decimal"
            defaultValue={i.openingBalance}
            placeholder="0.00"
          />
        </Field>
        <Field label="Opening balance date">
          <input
            type="date"
            name="openingBalanceDate"
            className="input"
            defaultValue={i.openingBalanceDate ?? today}
          />
        </Field>
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" name="isActive" defaultChecked={i.isActive ?? true} className="h-4 w-4" />
            Active
          </label>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" name="isOpenKhata" defaultChecked={i.isOpenKhata} className="h-4 w-4" />
            Open Khata client
          </label>
        </div>
        <Field label="Notes" className="sm:col-span-2">
          <textarea name="notes" className="textarea" rows={3} defaultValue={i.notes} />
        </Field>
      </div>

      <div className="flex justify-end gap-2 border-t border-[var(--surface-sunken)] pt-3">
        <SubmitButton>Save client</SubmitButton>
      </div>
    </form>
  );
}
