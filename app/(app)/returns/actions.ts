"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa, mulPaisa } from "@/lib/money";
import { parseDate, str, int } from "@/lib/helpers";
import { parseLines } from "@/lib/lines";
import { nextDocNo } from "@/lib/seq";
import { postMoney } from "@/lib/ledger";
import { restoreStock } from "@/lib/stock";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

/**
 * Record a material return.
 *
 * A return is three separate possible effects and this screen keeps them apart:
 *  1. return credit — reduces what the client owes (always)
 *  2. stock coming back in at its original cost (always, for stock items)
 *  3. an actual cash refund — only when explicitly requested here
 */
export async function createReturn(fd: FormData) {
  let user;
  try {
    user = await writeUser("returns");
  } catch (e) {
    back("/returns", "error", (e as Error).message);
  }

  const clientId = int(fd, "clientId") || null;
  const saleId = int(fd, "saleId") || null;
  let lines;
  try {
    lines = parseLines(fd.get("lines"));
  } catch (e) {
    back("/returns", "error", (e as Error).message);
  }
  if (!lines.length) back("/returns", "error", "Add at least one returned item.");

  const date = parseDate(fd.get("date"));
  const total = lines.reduce((a, l) => a + l.amountPaisa, 0);
  const refund = Math.min(toPaisa(str(fd, "refund")), total);
  const accountId = int(fd, "accountId") || null;
  if (refund > 0 && !accountId) back("/returns", "error", "Pick the account to refund from.");
  if (refund > 0 && !clientId) back("/returns", "error", "A cash refund needs a registered client.");

  let returnId = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const returnNo = await nextDocNo(tx, "RET", date);
      const r = await tx.materialReturn.create({
        data: {
          returnNo,
          date,
          clientId,
          saleId,
          totalPaisa: total,
          reason: str(fd, "reason"),
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });
      returnId = r.id;

      const mats = await tx.material.findMany({ where: { id: { in: lines.map((l) => l.materialId!).filter(Boolean) } } });
      const byId = new Map(mats.map((m) => [m.id, m]));

      let costTotal = 0;
      for (const l of lines) {
        if (!l.materialId) continue;
        const m = byId.get(l.materialId);
        if (!m) continue;
        // returning goods means putting them back at their sale cost basis
        const origItem = saleId
          ? await tx.directSaleItem.findFirst({ where: { saleId, materialId: l.materialId } })
          : null;
        const unitCost = origItem && origItem.qtyMicro
          ? Math.round(origItem.costPaisa / (origItem.qtyMicro / 1e6))
          : l.ratePaisa;
        const lineCost = mulPaisa(unitCost, l.qtyMicro);
        costTotal += lineCost;

        await tx.materialReturnItem.create({
          data: {
            returnId: r.id,
            materialId: m.id,
            qtyMicro: l.qtyMicro,
            unit: l.unit || m.unit,
            ratePaisa: l.ratePaisa,
            amountPaisa: l.amountPaisa,
            costPaisa: lineCost,
          },
        });

        await restoreStock(tx, {
          materialId: m.id,
          qtyMicro: l.qtyMicro,
          unit: l.unit || m.unit,
          costPaisa: lineCost,
          date,
          kind: "RETURN",
          sourceType: "RETURN",
          sourceId: r.id,
          notes: returnNo,
        });
      }

      await tx.materialReturn.update({ where: { id: r.id }, data: { costPaisa: costTotal } });

      if (refund > 0 && accountId) {
        await postMoney(tx, {
          accountId,
          date,
          amountPaisa: refund,
          direction: "OUT",
          partyType: "CLIENT",
          partyId: clientId,
          sourceType: "RETURN_REFUND",
          sourceId: r.id,
          reference: returnNo,
          notes: "Cash refund for returned goods",
          createdBy: user.username,
        });
      }

      await tx.auditLog.create({
        data: {
          username: user.username,
          module: "returns",
          action: "CREATE",
          entityType: "MaterialReturn",
          entityId: r.id,
          detail: JSON.stringify({ returnNo, total, refund, creditOnly: total - refund }),
        },
      });
    });
  } catch (e) {
    back("/returns", "error", (e as Error).message);
  }

  revalidatePath("/returns");
  revalidatePath("/stock");
  back("/returns", "ok", "Return recorded: stock restored, credit issued" + (refund > 0 ? " and cash refunded." : " (no cash paid out)."));
}
