import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { supplierBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { Banner } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SuppliersPage({
  searchParams,
}: { searchParams: { q?: string; ok?: string; error?: string } }) {
  await pageUser("suppliers");
  const q = (searchParams.q || "").trim();

  const suppliers = await prisma.supplier.findMany({
    where: q ? { OR: [{ name: { contains: q } }, { phone: { contains: q } }] } : {},
    orderBy: { name: "asc" },
  });
  const withBal = await Promise.all(
    suppliers.map(async (s) => ({ ...s, balance: await supplierBalance(s.id) }))
  );
  const totalPayable = withBal.filter((s) => s.balance > 0).reduce((a, b) => a + b.balance, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight">Suppliers</h1>
          <p className="text-[13px] text-[#6f6a62]">
            {withBal.length} suppliers · {money(totalPayable)} payable
          </p>
        </div>
        <Link href="/suppliers/new" className="btn-primary">+ New Supplier</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="card">
        <div className="border-b border-[#e5e2db] p-3">
          <form action="/suppliers" className="flex gap-2">
            <input name="q" defaultValue={q} className="input max-w-xs" placeholder="Search suppliers…" />
            <button className="btn-ghost">Search</button>
            {q ? <Link href="/suppliers" className="btn-ghost">Clear</Link> : null}
          </form>
        </div>
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th className="hidden sm:table-cell">Phone</th>
                <th className="num">Payable</th>
                <th className="hidden sm:table-cell">Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {withBal.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/suppliers/${s.id}`} className="font-medium hover:text-[#bf4726]">{s.name}</Link>
                  </td>
                  <td className="hidden sm:table-cell text-[#4a453f]">{s.phone || "—"}</td>
                  <td className="num font-semibold">
                    {s.balance > 0 ? <span className="text-[#a3231a]">{fmtPaisa(s.balance)}</span>
                      : s.balance < 0 ? <span className="text-[#1f6b33]">{fmtPaisa(s.balance)}</span>
                      : <span className="text-[#8a857d]">0.00</span>}
                  </td>
                  <td className="hidden sm:table-cell">
                    {s.isActive ? <span className="badge-green">Active</span> : <span className="badge-gray">Suspended</span>}
                  </td>
                  <td className="text-right"><Link href={`/suppliers/${s.id}`} className="btn-ghost btn-sm">Open</Link></td>
                </tr>
              ))}
              {withBal.length === 0 ? (
                <tr><td colSpan={5}><div className="empty">No suppliers yet. <Link href="/suppliers/new" className="link">Add one</Link></div></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
