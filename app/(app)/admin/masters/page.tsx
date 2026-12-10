import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { Banner, Field, SubmitButton } from "@/components/ui";
import { saveMasters } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function MastersPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("governance");

  const [accCats, clientCats, matCats, cfCats, cfSubs, cfParties, terms, loans, emails] = await Promise.all([
    prisma.accountCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.clientCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.materialCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.cashFlowCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.cashFlowSubcategory.findMany({ orderBy: { name: "asc" } }),
    prisma.cashFlowParty.findMany({ orderBy: { name: "asc" } }),
    prisma.termsAndConditions.findMany({ orderBy: { id: "desc" } }),
    prisma.loanParty.findMany({ orderBy: { name: "asc" } }),
    prisma.staffEmail.findMany({ orderBy: { email: "asc" } }),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Lists &amp; categories</h1>
          <p className="text-[13px] text-[var(--muted)]">Shared lookup lists used across the app</p>
        </div>
        <Link href="/admin/users" className="btn-ghost">← Admin</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <form action={saveMasters} className="card card-pad grid gap-3 sm:grid-cols-5">
      <CsrfInput />
        <Field label="List type *">
          <select name="kind" className="select" defaultValue="account_category">
            <option value="account_category">Account categories</option>
            <option value="client_category">Client categories</option>
            <option value="material_category">Material categories</option>
            <option value="cashflow_category">Cash flow categories</option>
            <option value="cashflow_subcategory">Cash flow subcategories</option>
            <option value="cashflow_party">Cash flow parties</option>
            <option value="loan_party">Loan parties</option>
            <option value="terms">Terms &amp; conditions</option>
            <option value="staff_email">Staff emails</option>
          </select>
        </Field>
        <Field label="Name *" className="sm:col-span-2"><input name="name" className="input" required /></Field>
        <Field label="Direction (cash flow)">
          <select name="direction" className="select" defaultValue="OUT"><option value="OUT">OUT</option><option value="IN">IN</option></select>
        </Field>
        <Field label="Parent (subcategory)">
          <select name="categoryId" className="select" defaultValue="">
            <option value="">—</option>
            {cfCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Body (terms)" className="sm:col-span-4"><input name="body" className="input" /></Field>
        <div className="flex items-end"><SubmitButton>Add entry</SubmitButton></div>
      </form>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <List title="Account categories" items={accCats.map((c) => c.name)} />
        <List title="Client categories" items={clientCats.map((c) => c.name)} />
        <List title="Material categories" items={matCats.map((c) => c.name)} />
        <List title="Cash flow categories" items={cfCats.map((c) => `${c.name} (${c.direction})`)} />
        <List title="Cash flow subcategories" items={cfSubs.map((c) => c.name)} />
        <List title="Cash flow parties" items={cfParties.map((c) => c.name)} />
        <List title="Loan parties" items={loans.map((c) => c.name)} />
        <List title="Terms &amp; conditions" items={terms.map((t) => t.title)} />
        <List title="Staff emails" items={emails.map((e) => e.email)} />
      </div>
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="card">
      <div className="border-b border-[var(--line)] px-4 py-2.5">
        <h2 className="section-title">{title}</h2>
      </div>
      <div className="divide-y divide-[var(--surface-sunken)] max-h-52 overflow-y-auto">
        {items.map((i, idx) => (
          <div key={idx} className="px-4 py-1.5 text-[12px] text-[#3a3631]">{i}</div>
        ))}
        {items.length === 0 ? <div className="px-4 py-3 text-[12px] text-[var(--faint)]">empty</div> : null}
      </div>
    </div>
  );
}
