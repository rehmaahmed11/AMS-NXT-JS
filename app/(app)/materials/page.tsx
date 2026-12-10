import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { Banner } from "@/components/ui";
import { saveMaterial, toggleMaterial } from "./actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function MaterialsPage({
  searchParams,
}: { searchParams: { ok?: string; error?: string; edit?: string } }) {
  await pageUser("materials");
  const [materials, cats, moves, outputMaterials] = await Promise.all([
    prisma.material.findMany({ orderBy: { name: "asc" } }),
    prisma.materialCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.stockMovement.findMany({ select: { materialId: true, unit: true, qtyMicro: true } }),
    prisma.material.findMany({ where: { unit: "KG", isService: false, isActive: true }, orderBy: { name: "asc" } }),
  ]);
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const onHand = new Map<string, number>();
  for (const m of moves) {
    const k = `${m.materialId}:${m.unit}`;
    onHand.set(k, (onHand.get(k) ?? 0) + m.qtyMicro);
  }
  const editing = searchParams.edit ? materials.find((m) => m.id === Number(searchParams.edit)) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Materials &amp; Services</h1>
          <p className="text-[13px] text-[var(--muted)]">{materials.length} materials · units never mixed</p>
        </div>
        <div className="flex gap-2">
          <Link href="/materials/categories" className="btn-ghost">Categories</Link>
          <Link href="/materials/services" className="btn-ghost">Services</Link>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="section-title">Catalogue</h2></div>
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>Material</th>
                  <th className="hidden sm:table-cell">Category</th>
                  <th>Unit</th>
                  <th className="num">Default rate</th>
                  <th className="num">On hand</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {materials.map((m) => {
                  const units = [...onHand.entries()].filter(([k]) => k.startsWith(`${m.id}:`));
                  return (
                    <tr key={m.id}>
                      <td>
                        <span className="font-medium">{m.name}</span>
                        {m.isBagConvertible ? <span className="badge-blue ml-1.5">{m.kgPerBag}kg/bag</span> : null}
                        {!m.isActive ? <span className="badge-gray ml-1.5">Suspended</span> : null}
                      </td>
                      <td className="hidden sm:table-cell text-[var(--muted)]">{m.categoryId ? catName.get(m.categoryId) ?? "—" : "—"}</td>
                      <td><span className="badge-gray">{m.unit}</span></td>
                      <td className="num">{fmtPaisa(m.defaultRatePaisa)}</td>
                      <td className="num">
                        {units.length === 0 ? <span className="text-[var(--muted)]">—</span> :
                          units.map(([k, v]) => <div key={k}>{fmtMicro(v, k.split(":")[1])}</div>)}
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          <Link href={`/materials?edit=${m.id}`} className="btn-ghost btn-sm">Edit</Link>
                          <form action={toggleMaterial}>
      <CsrfInput />
                            <input type="hidden" name="id" value={m.id} />
                            <button className="btn-ghost btn-sm">{m.isActive ? "Suspend" : "Restore"}</button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {materials.length === 0 ? <tr><td colSpan={6}><div className="empty">No materials yet</div></td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card card-pad h-fit">
          <h2 className="section-title mb-3">{editing ? `Edit: ${editing.name}` : "Add material"}</h2>
          <form action={saveMaterial} className="space-y-3">
      <CsrfInput />
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <div>
              <label className="label">Name *</label>
              <input name="name" className="input" defaultValue={editing?.name} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Unit *</label>
                <select name="unit" className="select" defaultValue={editing?.unit ?? "KG"}>
                  <option value="KG">KG</option>
                  <option value="BAGS">Bags</option>
                  <option value="TONS">Tons</option>
                  <option value="PCS">Pcs</option>
                </select>
              </div>
              <div>
                <label className="label">Category</label>
                <select name="categoryId" className="select" defaultValue={editing?.categoryId ?? ""}>
                  <option value="">— none —</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Default rate (Rs)</label>
                <input name="defaultRate" className="input num" inputMode="decimal" defaultValue={editing ? (editing.defaultRatePaisa / 100).toFixed(2) : ""} />
              </div>
              <div>
                <label className="label">Min stock</label>
                <input name="minStock" className="input num" inputMode="decimal" defaultValue={editing ? (editing.minStockMicro / 1e6).toString() : ""} />
              </div>
            </div>
            <div className="rounded-lg bg-[var(--surface-subtle)] p-3">
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" name="isBagConvertible" defaultChecked={editing?.isBagConvertible} className="h-4 w-4" />
                Bag/weight convertible (cement)
              </label>
              <div className="mt-2">
                <label className="label">KG per bag</label>
                <input name="kgPerBag" className="input num" inputMode="numeric" defaultValue={editing?.kgPerBag ?? 50} />
              </div>
              <div className="mt-2">
                <label className="label">Open cement output material</label>
                <select name="sourceMaterialId" className="select" defaultValue={editing?.sourceMaterialId ?? ""}>
                  <option value="">— required for conversion —</option>
                  {outputMaterials.filter((material) => material.id !== editing?.id).map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" name="isActive" defaultChecked={editing ? editing.isActive : true} className="h-4 w-4" /> Active
            </label>
            <div className="flex gap-2 pt-1">
              <button className="btn-primary flex-1">{editing ? "Save changes" : "Add material"}</button>
              {editing ? <Link href="/materials" className="btn-ghost">Cancel</Link> : null}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
