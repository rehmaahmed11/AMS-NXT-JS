import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa } from "@/lib/money";
import { fmtMicro } from "@/lib/units";
import { dateLabel } from "@/lib/helpers";
import PrintButton from "./PrintButton";

export const dynamic = "force-dynamic";

const UR = {
  bill: "بل",
  date: "تاریخ",
  client: "گاہک",
  item: "تفصیل",
  qty: "مقدار",
  rate: "ریٹ",
  amount: "رقم",
  total: "کل رقم",
  paid: "ادا شدہ",
  due: "باقی",
  thanks: "تشریف آوری کا شکریہ",
};

export default async function BillPage({
  params, searchParams,
}: { params: { id: string }; searchParams: { lang?: string } }) {
  await pageUser("bills");
  const id = Number(params.id);
  const sale = await prisma.directSale.findUnique({ where: { id }, include: { items: true } });
  if (!sale) notFound();

  const [settings, mats, client] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.material.findMany({ select: { id: true, name: true } }),
    sale.clientId ? prisma.client.findUnique({ where: { id: sale.clientId } }) : null,
  ]);
  const matName = new Map(mats.map((m) => [m.id, m.name]));
  const isUr = searchParams.lang === "UR";

  // QR encodes a public bill link; the base comes from settings so it is stable
  const base = settings?.qrPublicBase || "http://localhost:3000";
  const qrPayload = `${base}/public/bill/${sale.billNo}`;
  const qr = await makeQr(qrPayload);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-3 flex items-center justify-between no-print">
        <div className="flex gap-2">
          <Link href={`/sales/${id}`} className="btn-ghost btn-sm">← Bill detail</Link>
          <Link href={`/bills/${id}?lang=${isUr ? "EN" : "UR"}`} className="btn-ghost btn-sm">
            {isUr ? "English" : "اردو"}
          </Link>
        </div>
        <PrintButton />
      </div>

      <div
        className="print-page card bg-white p-6 shadow-sm sm:p-8"
        dir={isUr ? "rtl" : "ltr"}
        style={isUr ? { fontFamily: "'Noto Nastaliq Urdu', serif", lineHeight: 2 } : undefined}
      >
        <div className="flex items-start justify-between border-b-2 border-[var(--ink)] pb-4">
          <div className={isUr ? "text-right" : ""}>
            <div className="text-xl font-black tracking-tight text-[var(--brand)]">
              {settings?.companyName || "Fazal Building Materials"}
            </div>
            <div className="text-[12px] text-[var(--muted)]">{settings?.tagline}</div>
            <div className="mt-1 text-[11px] text-[var(--muted)]">{settings?.address}</div>
            <div className="text-[11px] text-[var(--muted)]">
              {[settings?.phone, settings?.phone2].filter(Boolean).join(" · ")}
              {settings?.ntn ? ` · NTN ${settings.ntn}` : ""}
            </div>
          </div>
          <div className="text-right">
            <div className="rounded-lg bg-[var(--ink)] px-3 py-1.5 text-center text-white">
              <div className="text-[9px] uppercase tracking-widest opacity-70">{isUr ? UR.bill : "SALE BILL"}</div>
              <div className="font-mono text-[13px] font-bold">{sale.billNo}</div>
            </div>
            <div className="mt-2 text-[11px] text-[var(--muted)]">{dateLabel(sale.date)}</div>
          </div>
        </div>

        <div className="grid gap-3 py-4 sm:grid-cols-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{isUr ? UR.client : "Billed to"}</div>
            <div className="text-[14px] font-bold">{sale.clientName}</div>
            {sale.clientPhone ? <div className="text-[12px] text-[var(--muted)]">{sale.clientPhone}</div> : null}
            {client?.address ? <div className="text-[12px] text-[var(--muted)]">{client.address}</div> : null}
          </div>
          <div className={isUr ? "text-left" : "text-right"}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              {isUr ? "قسم" : "Type"}
            </div>
            <div className="text-[12px]">{sale.category.replace("_", " ")}</div>
            {sale.vehicleNo ? <div className="text-[12px] text-[var(--muted)]">{sale.vehicleNo}</div> : null}
          </div>
        </div>

        <table className="w-full text-[12px]">
          <thead>
            <tr className="border-y border-[var(--line-strong)] bg-[var(--surface-subtle)]">
              <th className={`px-2 py-1.5 ${isUr ? "text-right" : "text-left"}`}>{isUr ? UR.item : "Item"}</th>
              <th className="px-2 py-1.5 text-right">{isUr ? UR.qty : "Qty"}</th>
              <th className="px-2 py-1.5 text-right">{isUr ? UR.rate : "Rate"}</th>
              <th className={`px-2 py-1.5 ${isUr ? "text-left" : "text-right"}`}>{isUr ? UR.amount : "Amount"}</th>
            </tr>
          </thead>
          <tbody>
            {sale.items.map((it) => (
              <tr key={it.id} className="border-b border-[var(--surface-sunken)]">
                <td className="px-2 py-1.5">{it.unit === "SERVICE" ? "Service" : (matName.get(it.materialId) ?? `Item ${it.materialId}`)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{it.unit === "SERVICE" ? "—" : fmtMicro(it.qtyMicro, it.unit)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{fmtPaisa(it.ratePaisa)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmtPaisa(it.amountPaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 flex justify-end">
          <table className="w-64 text-[12px]">
            <tbody>
              <tr><td className="py-0.5 text-[var(--muted)]">{isUr ? "ذیلی رقم" : "Subtotal"}</td><td className="py-0.5 text-right tabular-nums">{fmtPaisa(sale.subtotalPaisa)}</td></tr>
              {sale.discountPaisa ? <tr><td className="py-0.5 text-[var(--muted)]">Discount</td><td className="py-0.5 text-right tabular-nums">−{fmtPaisa(sale.discountPaisa)}</td></tr> : null}
              {sale.freightPaisa ? <tr><td className="py-0.5 text-[var(--muted)]">Delivery</td><td className="py-0.5 text-right tabular-nums">{fmtPaisa(sale.freightPaisa)}</td></tr> : null}
              <tr className="border-t border-[var(--line-strong)] font-bold"><td className="py-1">{isUr ? UR.total : "Total"}</td><td className="py-1 text-right tabular-nums">{fmtPaisa(sale.totalPaisa)}</td></tr>
              {sale.advanceAppliedPaisa ? <tr><td className="py-0.5 text-[var(--muted)]">{isUr ? "ایڈوانس" : "Booking advance"}</td><td className="py-0.5 text-right tabular-nums">{fmtPaisa(sale.advanceAppliedPaisa)}</td></tr> : null}
              <tr><td className="py-0.5 text-[var(--muted)]">{isUr ? UR.paid : "Paid"}</td><td className="py-0.5 text-right tabular-nums">{fmtPaisa(sale.paidNowPaisa + sale.advanceAppliedPaisa)}</td></tr>
              <tr className="font-bold text-[var(--danger)]"><td className="py-0.5">{isUr ? UR.due : "Balance due"}</td><td className="py-0.5 text-right tabular-nums">{fmtPaisa(sale.duePaisa)}</td></tr>
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex items-end justify-between border-t border-[var(--line)] pt-3">
          <div className="max-w-sm text-[10px] leading-relaxed text-[var(--muted)]">
            {isUr ? "شکریہ — مال فروخت کے بعد واپس نہیں ہوگا۔" : settings?.billTermsText}
            <div className="mt-2">{isUr ? UR.thanks : "Thank you for your business."}</div>
          </div>
          <div className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="Bill QR" className="h-24 w-24" />
            <div className="mt-1 text-[9px] text-[var(--muted)]">{isUr ? "بل دیکھنے کے لیے اسکین کریں" : "Scan to view bill"}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

async function makeQr(payload: string): Promise<string> {
  const { qrSvgAsync } = await import("@/lib/qr");
  return qrSvgAsync(payload);
}
