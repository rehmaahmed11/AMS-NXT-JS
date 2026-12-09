import Link from "next/link";
import { ContactRound, Plus, Tags } from "lucide-react";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { clientBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { Banner } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: { q?: string; ok?: string; error?: string; filter?: string };
}) {
  await pageUser("clients");

  const q = (searchParams.q || "").trim();
  const filter = searchParams.filter || "active";

  const clients = await prisma.client.findMany({
    where: {
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { phone: { contains: q } },
              { address: { contains: q } },
            ],
          }
        : {}),
      ...(filter === "active" ? { isActive: true } : filter === "suspended" ? { isActive: false } : {}),
    },
    orderBy: { name: "asc" },
  });

  const cats = await prisma.clientCategory.findMany({ orderBy: { name: "asc" } });
  const catName = new Map(cats.map((c) => [c.id, c.name]));

  const withBal = await Promise.all(
    clients.map(async (c) => ({ ...c, balance: await clientBalance(c.id) }))
  );

  const owing = withBal.filter((c) => c.balance > 0);
  const totalOwed = owing.reduce((a, b) => a + b.balance, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--brand)]"><ContactRound size={12} /> Relationships</div>
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">{withBal.length} listed · {owing.length} owe a total of {money(totalOwed)}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/clients/categories" className="btn-ghost"><Tags size={15} /> Categories</Link>
          <Link href="/clients/new" className="btn-primary"><Plus size={15} /> New Client</Link>
        </div>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="card">
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
          <form className="flex flex-1 gap-2" action="/clients">
            <input
              name="q"
              defaultValue={q}
              className="input max-w-xs"
              placeholder="Search name, phone, address…"
            />
            <button className="btn-ghost" type="submit">
              Search
            </button>
            {q ? (
              <Link href="/clients" className="btn-ghost">
                Clear
              </Link>
            ) : null}
          </form>
          <div className="flex gap-1">
            {[
              ["active", "Active"],
              ["suspended", "Suspended"],
              ["all", "All"],
            ].map(([k, l]) => (
              <Link
                key={k}
                href={`/clients?filter=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                className={filter === k ? "btn-dark btn-sm" : "btn-ghost btn-sm"}
              >
                {l}
              </Link>
            ))}
          </div>
        </div>

        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr>
                <th>Client</th>
                <th className="hidden sm:table-cell">Phone</th>
                <th className="hidden md:table-cell">Category</th>
                <th className="num">Balance</th>
                <th className="hidden sm:table-cell">Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {withBal.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/clients/${c.id}`} className="font-medium hover:text-[var(--brand)]">
                      {c.name}
                    </Link>
                    <div className="text-[11px] text-[var(--muted)] sm:hidden">{c.phone || "no phone"}</div>
                  </td>
                  <td className="hidden sm:table-cell text-[#35443e]">{c.phone || "—"}</td>
                  <td className="hidden md:table-cell text-[var(--muted)]">
                    {c.categoryId ? catName.get(c.categoryId) ?? "—" : "—"}
                  </td>
                  <td className="num font-semibold">
                    {c.balance > 0 ? (
                      <span className="text-[var(--danger)]">{fmtPaisa(c.balance)}</span>
                    ) : c.balance < 0 ? (
                      <span className="text-[var(--success)]">{fmtPaisa(c.balance)}</span>
                    ) : (
                      <span className="text-[var(--muted)]">0.00</span>
                    )}
                  </td>
                  <td className="hidden sm:table-cell">
                    {c.isActive ? (
                      <span className="badge-green">Active</span>
                    ) : (
                      <span className="badge-gray">Suspended</span>
                    )}
                    {c.isOpenKhata ? <span className="badge-brick ml-1">Open Khata</span> : null}
                  </td>
                  <td className="text-right">
                    <Link href={`/clients/${c.id}`} className="btn-ghost btn-sm">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
              {withBal.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">
                      No clients match. <Link href="/clients/new" className="link">Add one</Link>
                    </div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
