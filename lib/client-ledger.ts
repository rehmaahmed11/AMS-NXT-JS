import { fmtPaisa } from "./money";

export type ClientLedgerRow = {
  date: Date;
  kind: string;
  ref: string;
  debit: number;
  credit: number;
  href?: string;
  note?: string;
};

type ClientLedgerInput = {
  client: {
    openingBalancePaisa: number;
    openingBalanceDate: Date | null;
    createdAt: Date;
  };
  sales: {
    id: number;
    date: Date;
    category: string;
    billNo: string;
    totalPaisa: number;
    isVoid: boolean;
  }[];
  txs: {
    id: number;
    date: Date;
    amountPaisa: number;
    direction: string;
    sourceType: string;
    reference: string;
    notes: string;
    isVoid: boolean;
  }[];
  returns: {
    id: number;
    date: Date;
    returnNo: string;
    totalPaisa: number;
    isVoid: boolean;
  }[];
  waives: {
    date: Date;
    amountPaisa: number;
    reason: string;
  }[];
  bookings: {
    id: number;
    date: Date;
    bookingNo: string;
    advancePaisa: number;
    status: string;
  }[];
  advanceApplications: {
    bookingId: number;
    saleId: number;
    amountPaisa: number;
    reversedPaisa: number;
  }[];
};

/**
 * Client statement rows use the same sign convention as clientBalanceTx:
 * debit increases what the client owes; credit reduces it.
 *
 * Booking advances are already receipts in the money ledger. Applying one to a
 * delivery bill is a liability settlement, not a second cash movement, so the
 * application is shown as a memo and never duplicated as another credit.
 */
export function buildClientLedgerRows(input: ClientLedgerInput): ClientLedgerRow[] {
  const rows: ClientLedgerRow[] = [];
  const { client, sales, txs, returns, waives, bookings, advanceApplications } = input;

  if (client.openingBalancePaisa !== 0) {
    rows.push({
      date: client.openingBalanceDate ?? client.createdAt,
      kind: "Opening",
      ref: "—",
      debit: client.openingBalancePaisa > 0 ? client.openingBalancePaisa : 0,
      credit: client.openingBalancePaisa < 0 ? -client.openingBalancePaisa : 0,
    });
  }

  const activeAdvanceBySale = new Map<number, { applied: number; released: number }>();
  for (const application of advanceApplications) {
    const applied = Math.max(0, application.amountPaisa - application.reversedPaisa);
    const released = Math.max(0, application.reversedPaisa);
    activeAdvanceBySale.set(application.saleId, { applied, released });
  }

  for (const sale of sales) {
    if (sale.isVoid) continue;
    const advance = activeAdvanceBySale.get(sale.id);
    const note = advance
      ? `Booking advance ${fmtPaisa(advance.applied)} applied${advance.released ? ` · ${fmtPaisa(advance.released)} released by returns` : ""}`
      : undefined;
    rows.push({
      date: sale.date,
      kind: `Sale (${sale.category.replace("_", " ")})`,
      ref: sale.billNo,
      debit: sale.totalPaisa,
      credit: 0,
      href: `/sales/${sale.id}`,
      note,
    });
  }

  // Booking rows are informational. The cash receipt itself is the BOOKING
  // transaction below; this memo keeps the liability and its application visible
  // without changing the client's balance or recognising revenue.
  for (const booking of bookings) {
    if (booking.status === "CANCELLED") continue;
    const applied = advanceApplications
      .filter((application) => application.bookingId === booking.id)
      .reduce((sum, application) => sum + Math.max(0, application.amountPaisa - application.reversedPaisa), 0);
    const available = Math.max(0, booking.advancePaisa - applied);
    rows.push({
      date: booking.date,
      kind: "Booking (not revenue)",
      ref: booking.bookingNo,
      debit: 0,
      credit: 0,
      href: `/bookings/${booking.id}`,
      note: `Advance ${fmtPaisa(booking.advancePaisa)} received · ${fmtPaisa(applied)} applied · ${fmtPaisa(available)} available`,
    });
  }

  for (const materialReturn of returns) {
    if (materialReturn.isVoid) continue;
    rows.push({
      date: materialReturn.date,
      kind: "Return credit",
      ref: materialReturn.returnNo,
      debit: 0,
      credit: materialReturn.totalPaisa,
      href: `/returns?open=${materialReturn.id}`,
    });
  }

  for (const waive of waives) {
    rows.push({
      date: waive.date,
      kind: "Waive off",
      ref: waive.reason || "—",
      debit: 0,
      credit: waive.amountPaisa,
    });
  }

  for (const tx of txs) {
    if (tx.isVoid) continue;
    const isReceipt = tx.direction === "IN";
    rows.push({
      date: tx.date,
      kind: tx.sourceType === "BOOKING"
        ? "Booking advance (liability)"
        : `${isReceipt ? "Receipt" : "Refund"} · ${tx.sourceType.replace("_", " ")}`,
      ref: tx.reference || `#${tx.id}`,
      debit: isReceipt ? 0 : tx.amountPaisa,
      credit: isReceipt ? tx.amountPaisa : 0,
      note: tx.notes,
    });
  }

  rows.sort((a, b) => a.date.getTime() - b.date.getTime());
  return rows;
}
