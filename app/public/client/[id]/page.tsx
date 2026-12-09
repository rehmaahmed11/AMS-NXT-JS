import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { clientBalance } from "@/lib/ledger";
import { fmtPaisa } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

/** Public client ledger reached by a shared QR link. Anyone with the link sees it. */
export default async function PublicClient({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  const client = await prisma.client.findUnique({ where: { id } });
  if (!client) notFound();

  const [settings, sales, txs] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.directSale.findMany({ where: { clientId: id, isVoid: false }, orderBy: { date: "asc" } }),
    prisma.accountTransaction.findMany({ where: { partyType: "CLIENT", partyId: id, isVoid: false }, orderBy: { date: "asc" } }),
  ]);
  const balance = await clientBalance(id);

  return (
    <div className="mx-auto max-w-lg p-4">
      <div className="card p-5">
        <div className="border-b border-[var(--line)] pb-3">
          <div className="text-lg font-black text-[var(--brand)]">{settings?.companyName}</div>
          <div className="mt-2 text-[14px] font-bold">{client.name}</div>
          <div className="text-[11px] text-[var(--muted)]">{client.phone || ""}</div>
        </div>

        <div className="py-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Current balance</div>
          <div className={`text-2xl font-black tabular-nums ${balance > 0 ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
            Rs {fmtPaisa(balance)}
          </div>
          <div className="text-[11px] text-[var(--muted)]">{balance > 0 ? "payable by client" : balance < 0 ? "advance held" : "settled"}</div>
        </div>

        <div className="border-t border-[var(--line)] pt-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Recent activity</div>
          <table className="mt-1 w-full text-[12px]">
            <tbody>
              {sales.slice(-8).reverse().map((s) => (
                <tr key={`s${s.id}`} className="border-b border-[var(--surface-sunken)]">
                  <td className="py-1.5 text-[var(--muted)]">{dateLabel(s.date)}</td>
                  <td className="py-1.5 font-mono text-[11px]">{s.billNo}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtPaisa(s.totalPaisa)}</td>
                </tr>
              ))}
              {txs.slice(-5).reverse().map((t) => (
                <tr key={`t${t.id}`} className="border-b border-[var(--surface-sunken)]">
                  <td className="py-1.5 text-[var(--muted)]">{dateLabel(t.date)}</td>
                  <td className="py-1.5">{t.direction === "IN" ? "Payment received" : "Refund"}</td>
                  <td className="py-1.5 text-right tabular-nums text-[var(--success)]">{fmtPaisa(t.amountPaisa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-center text-[10px] text-[var(--faint)]">
          Shared live ledger link — whoever holds the link can see this
        </p>
      </div>
    </div>
  );
}
