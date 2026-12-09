import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { clientBalance } from "@/lib/ledger";
import { fmtPaisa, money } from "@/lib/money";
import { dateInput, dateLabel } from "@/lib/helpers";
import { Banner } from "@/components/ui";
import { saveClient, toggleClient } from "../actions";
import ClientForm from "../ClientForm";

export const dynamic = "force-dynamic";

type LedgerRow = {
  date: Date;
  kind: string;
  ref: string;
  debit: number; // increases what client owes
  credit: number; // decreases
  href?: string;
  note?: string;
};

export default async function ClientDetail({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { ok?: string; error?: string; edit?: string };
}) {
  await pageUser("clients");
  const id = Number(params.id);
  const client = await prisma.client.findUnique({ where: { id } });
  if (!client) notFound();

  const cats = await prisma.clientCategory.findMany({ orderBy: { name: "asc" } });
  const [sales, txs, returns, waives, bookings, promises] = await Promise.all([
    prisma.directSale.findMany({ where: { clientId: id }, orderBy: { date: "asc" } }),
    prisma.accountTransaction.findMany({
      where: { partyType: "CLIENT", partyId: id },
      orderBy: { date: "asc" },
    }),
    prisma.materialReturn.findMany({ where: { clientId: id } }),
    prisma.waiveOff.findMany({ where: { clientId: id } }),
    prisma.booking.findMany({ where: { clientId: id }, orderBy: { date: "asc" } }),
    prisma.paymentPromise.findMany({ where: { clientId: id }, orderBy: { dueAt: "desc" }, take: 5 }),
  ]);

  const balance = await clientBalance(id);

  // ── build the ledger ──
  const rows: LedgerRow[] = [];

  if (client.openingBalancePaisa !== 0) {
    rows.push({
      date: client.openingBalanceDate ?? client.createdAt,
      kind: "Opening",
      ref: "—",
      debit: client.openingBalancePaisa > 0 ? client.openingBalancePaisa : 0,
      credit: client.openingBalancePaisa < 0 ? -client.openingBalancePaisa : 0,
    });
  }

  for (const s of sales) {
    if (s.isVoid) continue;
    rows.push({
      date: s.date,
      kind: `Sale (${s.category.replace("_", " ")})`,
      ref: s.billNo,
      debit: s.totalPaisa,
      credit: 0,
      href: `/sales/${s.id}`,
    });
    if (s.paidNowPaisa > 0) {
      // the cash side is already in txs below; nothing to add here
    }
  }

  for (const b of bookings) {
    if (b.status === "CANCELLED") continue;
    rows.push({
      date: b.date,
      kind: "Booking (not revenue)",
      ref: b.bookingNo,
      debit: 0,
      credit: 0,
      href: `/bookings/${b.id}`,
      note: `Advance ${fmtPaisa(b.advancePaisa)} held`,
    });
  }

  for (const r of returns) {
    if (r.isVoid) continue;
    rows.push({
      date: r.date,
      kind: "Return credit",
      ref: r.returnNo,
      debit: 0,
      credit: r.totalPaisa,
      href: `/returns/${r.id}`,
    });
  }

  for (const w of waives) {
    rows.push({
      date: w.date,
      kind: "Waive off",
      ref: w.reason || "—",
      debit: 0,
      credit: w.amountPaisa,
    });
  }

  for (const t of txs) {
    if (t.isVoid) continue;
    // Booking advances and sale receipts both land here; direction decides the effect
    const isReceipt = t.direction === "IN";
    rows.push({
      date: t.date,
      kind: `${isReceipt ? "Receipt" : "Refund"} · ${t.sourceType.replace("_", " ")}`,
      ref: t.reference || `#${t.id}`,
      debit: isReceipt ? 0 : t.amountPaisa,
      credit: isReceipt ? t.amountPaisa : 0,
      note: t.notes,
    });
  }

  rows.sort((a, b) => a.date.getTime() - b.date.getTime());

  let running = 0;
  const withRunning = rows.map((r) => {
    running += r.debit - r.credit;
    return { ...r, running };
  });

  const totalBilled = sales.filter((s) => !s.isVoid).reduce((a, b) => a + b.totalPaisa, 0);
  const totalPaid = txs
    .filter((t) => !t.isVoid && t.direction === "IN")
    .reduce((a, b) => a + b.amountPaisa, 0);

  const editing = searchParams.edit === "1";

  return (
    <div className="space-y-4">
      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/clients" className="text-[12px] text-[var(--muted)] hover:text-[var(--brand)]">
              Clients
            </Link>
            <span className="text-[#c9c5bc]">/</span>
            <h1 className="page-title">{client.name}</h1>
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--muted)]">
            {[client.phone, client.address].filter(Boolean).join(" · ") || "No contact details"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/sales/new?clientId=${id}`} className="btn-primary btn-sm">
            New sale
          </Link>
          <Link href={`/accounts/payments?party=client&id=${id}`} className="btn-ghost btn-sm">
            Receive payment
          </Link>
          <Link href={`/clients/${id}?edit=1`} className="btn-ghost btn-sm">
            Edit
          </Link>
          <form action={toggleClient}>
            <input type="hidden" name="id" value={id} />
            <button className={client.isActive ? "btn-ghost btn-sm" : "btn-primary btn-sm"}>
              {client.isActive ? "Suspend" : "Restore"}
            </button>
          </form>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="kpi">
          <div className="kpi-label">Outstanding</div>
          <div className={`kpi-value ${balance > 0 ? "text-[var(--danger)]" : balance < 0 ? "text-[var(--success)]" : ""}`}>
            {money(balance)}
          </div>
          <div className="kpi-sub">{balance > 0 ? "Client owes us" : balance < 0 ? "We owe client" : "Settled"}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Total billed</div>
          <div className="kpi-value">{money(totalBilled)}</div>
          <div className="kpi-sub">{sales.filter((s) => !s.isVoid).length} bills</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Total received</div>
          <div className="kpi-value text-[var(--success)]">{money(totalPaid)}</div>
          <div className="kpi-sub">Receipts &amp; advances</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Open promises</div>
          <div className="kpi-value">
            {promises.filter((p) => p.status === "OPEN").length}
          </div>
          <div className="kpi-sub">
            {money(promises.filter((p) => p.status === "OPEN").reduce((a, b) => a + b.amountPaisa, 0))}
          </div>
        </div>
      </div>

      {editing ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Edit client</h2>
            <Link href={`/clients/${id}`} className="btn-ghost btn-sm">
              Cancel
            </Link>
          </div>
          <ClientForm
            action={saveClient}
            cats={cats}
            today={dateInput(new Date())}
            initial={{
              id: client.id,
              name: client.name,
              phone: client.phone,
              phone2: client.phone2,
              address: client.address,
              notes: client.notes,
              categoryId: client.categoryId,
              openingBalance: (client.openingBalancePaisa / 100).toFixed(2),
              openingBalanceDate: dateInput(client.openingBalanceDate),
              isActive: client.isActive,
              isOpenKhata: client.isOpenKhata,
            }}
          />
        </div>
      ) : null}

      <div className="card">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <h2 className="section-title">Account ledger</h2>
          <span className="text-[12px] text-[var(--muted)]">
            Debit increases balance · Credit reduces it
          </span>
        </div>
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Particulars</th>
                <th>Reference</th>
                <th className="num">Debit</th>
                <th className="num">Credit</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {withRunning.map((r, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap text-[12px] text-[var(--muted)]">{dateLabel(r.date)}</td>
                  <td>
                    {r.href ? (
                      <Link href={r.href} className="hover:text-[var(--brand)]">
                        {r.kind}
                      </Link>
                    ) : (
                      r.kind
                    )}
                    {r.note ? (
                      <div className="text-[11px] text-[var(--muted)]">{r.note}</div>
                    ) : null}
                  </td>
                  <td className="font-mono text-[11px] text-[var(--muted)]">{r.ref}</td>
                  <td className="num">{r.debit ? fmtPaisa(r.debit) : ""}</td>
                  <td className="num">{r.credit ? fmtPaisa(r.credit) : ""}</td>
                  <td className="num font-semibold">{fmtPaisa(r.running)}</td>
                </tr>
              ))}
              {withRunning.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">No ledger activity yet</div>
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="bg-[var(--surface-subtle)] font-bold">
                <td colSpan={5} className="px-3 py-2 text-right text-[12px] uppercase tracking-wider text-[var(--muted)]">
                  Closing balance
                </td>
                <td className="num px-3 py-2">{fmtPaisa(balance)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3">
            <h2 className="section-title">Bills</h2>
          </div>
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Date</th>
                  <th className="num">Total</th>
                  <th className="num">Due</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="font-mono text-[12px]">
                      <Link href={`/sales/${s.id}`} className="link">
                        {s.billNo}
                      </Link>
                    </td>
                    <td className="text-[12px]">{dateLabel(s.date)}</td>
                    <td className="num">{fmtPaisa(s.totalPaisa)}</td>
                    <td className="num">{s.duePaisa ? fmtPaisa(s.duePaisa) : "—"}</td>
                  </tr>
                ))}
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <div className="empty">No bills</div>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="border-b border-[var(--line)] px-4 py-3">
            <h2 className="section-title">Payment promises</h2>
          </div>
          <div className="divide-y divide-[var(--surface-sunken)]">
            {promises.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-2">
                <div>
                  <div className="text-[13px] font-medium">{fmtPaisa(p.amountPaisa)}</div>
                  <div className="text-[11px] text-[var(--muted)]">due {dateLabel(p.dueAt)}</div>
                </div>
                <span className={p.status === "KEPT" ? "badge-green" : p.status === "BROKEN" ? "badge-red" : "badge-amber"}>
                  {p.status}
                </span>
              </div>
            ))}
            {promises.length === 0 ? <div className="empty">No promises recorded</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
