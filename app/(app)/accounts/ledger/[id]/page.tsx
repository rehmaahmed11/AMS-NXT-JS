import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { accountBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

export default async function AccountLedger({ params }: { params: { id: string } }) {
  await pageUser("accounts");
  const id = Number(params.id);
  const account = await prisma.account.findUnique({ where: { id } });
  if (!account) notFound();

  const txs = await prisma.accountTransaction.findMany({ where: { accountId: id }, orderBy: [{ date: "asc" }, { id: "asc" }] });
  const balance = await accountBalance(prisma as never, id);

  let run = account.openingBalanceDate && account.openingBalancePaisa ? account.openingBalancePaisa : account.openingBalancePaisa;
  const rows = txs.filter((t) => !t.isVoid).map((t) => {
    run += t.direction === "IN" ? t.amountPaisa : -t.amountPaisa;
    return { ...t, run };
  });

  const totalIn = rows.filter((r) => r.direction === "IN").reduce((a, b) => a + b.amountPaisa, 0);
  const totalOut = rows.filter((r) => r.direction === "OUT").reduce((a, b) => a + b.amountPaisa, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/accounts" className="text-[12px] text-[#8a857d] hover:text-[#bf4726]">Accounts</Link>
            <span className="text-[#c9c5bc]">/</span>
            <h1 className="text-lg font-bold tracking-tight">{account.name}</h1>
          </div>
          <p className="text-[13px] text-[#6f6a62]">{account.kind}{account.number ? ` · ${account.number}` : ""}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="kpi"><div className="kpi-label">Balance</div><div className={`kpi-value ${balance < 0 ? "text-[#a3231a]" : ""}`}>{money(balance)}</div></div>
        <div className="kpi"><div className="kpi-label">Opening</div><div className="kpi-value">{money(account.openingBalancePaisa)}</div></div>
        <div className="kpi"><div className="kpi-label">Total in</div><div className="kpi-value text-[#1f6b33]">{money(totalIn)}</div></div>
        <div className="kpi"><div className="kpi-label">Total out</div><div className="kpi-value text-[#a3231a]">{money(totalOut)}</div></div>
      </div>

      <div className="card">
        <div className="border-b border-[#e5e2db] px-4 py-3"><h2 className="section-title">Movements</h2></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Date</th><th>Particulars</th><th>Source</th><th className="num">In</th><th className="num">Out</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="whitespace-nowrap text-[12px] text-[#6f6a62]">{dateLabel(t.date)}</td>
                  <td>
                    <div>{t.notes || t.reference || t.partyType || "Movement"}</div>
                    {t.reference && t.notes ? <div className="font-mono text-[11px] text-[#8a857d]">{t.reference}</div> : null}
                  </td>
                  <td><span className="badge-gray">{t.sourceType || "—"}</span></td>
                  <td className="num text-[#1f6b33]">{t.direction === "IN" ? fmtPaisa(t.amountPaisa) : ""}</td>
                  <td className="num text-[#a3231a]">{t.direction === "OUT" ? fmtPaisa(t.amountPaisa) : ""}</td>
                  <td className="num font-semibold">{fmtPaisa(t.run)}</td>
                </tr>
              ))}
              {rows.length === 0 ? <tr><td colSpan={6}><div className="empty">No movements on this account</div></td></tr> : null}
            </tbody>
            <tfoot><tr className="bg-[#faf9f7] font-bold">
              <td colSpan={5} className="px-3 py-2 text-right text-[12px] uppercase tracking-wider text-[#6f6a62]">Closing balance</td>
              <td className="num px-3 py-2">{fmtPaisa(balance)}</td>
            </tr></tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
