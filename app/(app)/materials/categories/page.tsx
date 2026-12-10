import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { Banner } from "@/components/ui";
import { saveMaterialCategory } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function MaterialCategories({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("materials");
  const cats = await prisma.materialCategory.findMany({ orderBy: { name: "asc" } });
  const counts = await prisma.material.groupBy({ by: ["categoryId"], _count: true });
  const countOf = new Map(counts.map((c) => [c.categoryId, c._count]));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title">Material categories</h1>
        <Link href="/materials" className="btn-ghost btn-sm">← Materials</Link>
      </div>
      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>
      <form action={saveMaterialCategory} className="card flex gap-2 p-3">
      <CsrfInput />
        <input name="name" className="input" placeholder="New category name" required />
        <button className="btn-primary whitespace-nowrap">Add</button>
      </form>
      <div className="card divide-y divide-[var(--surface-sunken)]">
        {cats.map((c) => (
          <div key={c.id} className="flex items-center justify-between px-4 py-2.5">
            <span className="text-[13px] font-medium">{c.name}</span>
            <span className="text-[12px] text-[var(--muted)]">{countOf.get(c.id) ?? 0} materials</span>
          </div>
        ))}
        {cats.length === 0 ? <div className="empty">No categories yet</div> : null}
      </div>
    </div>
  );
}
