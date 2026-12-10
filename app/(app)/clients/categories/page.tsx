import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { Banner } from "@/components/ui";
import { saveClientCategory } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function ClientCategories({
  searchParams,
}: {
  searchParams: { ok?: string; error?: string };
}) {
  await pageUser("clients");
  const cats = await prisma.clientCategory.findMany({ orderBy: { name: "asc" } });
  const counts = await prisma.client.groupBy({ by: ["categoryId"], _count: true });
  const countOf = new Map(counts.map((c) => [c.categoryId, c._count]));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title">Client categories</h1>
        <Link href="/clients" className="btn-ghost btn-sm">← Clients</Link>
      </div>
      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <form action={saveClientCategory} className="card flex gap-2 p-3">
      <CsrfInput />
        <input name="name" className="input" placeholder="New category name" required />
        <button className="btn-primary whitespace-nowrap">Add</button>
      </form>

      <div className="card divide-y divide-[var(--surface-sunken)]">
        {cats.map((c) => (
          <div key={c.id} className="flex items-center justify-between px-4 py-2.5">
            <span className="text-[13px] font-medium">{c.name}</span>
            <span className="text-[12px] text-[var(--muted)]">{countOf.get(c.id) ?? 0} clients</span>
          </div>
        ))}
        {cats.length === 0 ? <div className="empty">No categories yet</div> : null}
      </div>
    </div>
  );
}
