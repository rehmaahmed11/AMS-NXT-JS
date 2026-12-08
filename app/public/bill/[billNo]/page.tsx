import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { fmtPaisa } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { dateLabel } from "@/lib/helpers";

export const dynamic = "force-dynamic";

/** Public, read-only bill view reached by scanning the bill QR. */
export default async function PublicBill({ params }: { params: { billNo: string } }) {
  const sale = await prisma.directSale.findUnique({
    where: { billNo: params.billNo },
    include: { items: true },
  });
  if (!sale) notFound();

  const [settings, mats] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.material.findMany({ select: { id: true, name: true } }),
  ]);
  const matName = new Map(mats.map((m) => [m.id, m.name]));

  return (
    <div className="mx-auto max-w-lg p-4">
      <div className="card p-5">
        <div className="border-b border-[#e5e2db] pb-3 text-center">
          <div className="text-lg font-black text-[#bf4726]">{settings?.companyName}</div>
          <div className="text-[11px] text-[#6f6a62]">{settings?.address}</div>
          <div className="mt-2 font-mono text-[13px] font-bold">{sale.billNo}</div>
          <div className="text-[11px] text-[#6f6a62]">{dateLabel(sale.date)}</div>
        </div>

        <div className="py-3 text-[13px]">
          <div className="flex justify-between"><span className="text-[#6f6a62]">Client</span><span className="font-semibold">{sale.clientName}</span></div>
          <div className="mt-1 flex justify-between"><span className="text-[#6f6a62]">Type</span><span>{sale.category.replace("_", " ")}</span></div>
        </div>

        <table className="w-full text-[12px]">
          <tbody>
            {sale.items.map((it) => (
              <tr key={it.id} className="border-b border-[#f0eee9]">
                <td className="py-1.5">{it.unit === "SERVICE" ? "Service" : matName.get(it.materialId)}</td>
                <td className="py-1.5 text-right tabular-nums text-[#6f6a62]">{it.unit === "SERVICE" ? "" : fmtMicro(it.qtyMicro, it.unit)}</td>
                <td className="py-1.5 text-right tabular-nums font-semibold">{fmtPaisa(it.amountPaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 space-y-1 border-t border-[#e5e2db] pt-2 text-[13px]">
          <div className="flex justify-between"><span className="text-[#6f6a62]">Total</span><span className="font-bold tabular-nums">{fmtPaisa(sale.totalPaisa)}</span></div>
          <div className="flex justify-between"><span className="text-[#6f6a62]">Paid</span><span className="tabular-nums">{fmtPaisa(sale.paidNowPaisa)}</span></div>
          <div className="flex justify-between font-bold text-[#a3231a]"><span>Balance</span><span className="tabular-nums">{fmtPaisa(sale.duePaisa)}</span></div>
        </div>

        {sale.isVoid ? <div className="mt-3 rounded bg-[#fdecea] px-3 py-2 text-center text-[12px] font-bold text-[#a3231a]">THIS BILL HAS BEEN VOIDED</div> : null}

        <p className="mt-4 text-center text-[10px] text-[#a8a29a]">
          Live bill view · amounts are as recorded at the time of the sale
        </p>
      </div>
    </div>
  );
}
