import { Prisma } from "@prisma/client";

/**
 * Allocate the next document number for a namespace, e.g. SALE-2026 -> SALE-2026-000123.
 * Runs inside the caller's transaction so numbers cannot be handed out twice.
 */
export async function nextDocNo(
  tx: Prisma.TransactionClient,
  prefix: string,
  date: Date = new Date()
): Promise<string> {
  const year = date.getFullYear();
  const namespace = `${prefix}-${year}`;
  const row = await tx.billCounter.upsert({
    where: { namespace },
    create: { namespace, lastNo: 1 },
    update: { lastNo: { increment: 1 } },
  });
  return `${namespace}-${String(row.lastNo).padStart(6, "0")}`;
}

/** Display sequence for list screens (entry_seq is a display id, not a sort key). */
export async function nextEntrySeq(tx: Prisma.TransactionClient): Promise<number> {
  const n = await tx.pendingBill.count();
  return n + 1;
}
