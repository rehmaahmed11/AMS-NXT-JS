import Link from "next/link";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { dateInput } from "@/lib/helpers";
import { Banner } from "@/components/ui";
import SaleForm from "./SaleForm";

export const dynamic = "force-dynamic";

export default async function NewSalePage({
  searchParams,
}: { searchParams: { clientId?: string; bookingId?: string; error?: string; ok?: string; taskId?: string; draft?: string } }) {
  const user = await pageUser("sales");
  const draft = searchParams.draft
    ? await prisma.directSaleDraft.findFirst({ where: { id: Number(searchParams.draft), createdBy: user.username } })
    : null;
  let draftValues: Record<string, string> = {};
  if (draft) {
    try {
      const entries = JSON.parse(draft.payload) as [string, string][];
      draftValues = Object.fromEntries(entries);
    } catch { /* ignore a malformed draft */ }
  }
  let draftLines: { materialId: string; qty: string; unit: string; rate: string; description?: string; serviceId?: string; isService?: boolean }[] = [];
  try {
    const parsed = JSON.parse(draftValues.lines || "[]");
    if (Array.isArray(parsed)) draftLines = parsed;
  } catch { /* start with a blank line */ }

  const [clients, materials, accounts, drivers, bookings, moves, services, settings, task] =
    await Promise.all([
      prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.material.findMany({ where: { isActive: true, isService: false }, orderBy: { name: "asc" } }),
      prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
      prisma.deliveryPerson.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.booking.findMany({
        where: { status: { in: ["OPEN", "PARTIAL"] } },
        orderBy: { date: "desc" },
        include: { items: true },
      }),
      prisma.stockMovement.findMany({ select: { materialId: true, unit: true, qtyMicro: true } }),
      prisma.service.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.settings.findUnique({ where: { id: 1 } }),
      searchParams.taskId
        ? prisma.taskerTask.findUnique({
            where: { id: Number(searchParams.taskId) },
            include: { items: true },
          })
        : null,
    ]);

  const stockByMat = new Map<string, { unit: string; qtyMicro: number }[]>();
  for (const m of moves) {
    const arr = stockByMat.get(String(m.materialId)) ?? [];
    const f = arr.find((x) => x.unit === m.unit);
    if (f) f.qtyMicro += m.qtyMicro;
    else arr.push({ unit: m.unit, qtyMicro: m.qtyMicro });
    stockByMat.set(String(m.materialId), arr);
  }

  const preselected = draftLines.length ? draftLines : task
    ? task.items.map((it: { materialId: number; qtyMicro: number; unit: string }) => ({
        materialId: String(it.materialId),
        qty: (it.qtyMicro / 1e6).toString(),
        unit: it.unit,
        rate: "",
      }))
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">New sale</h1>
          <p className="text-[13px] text-[var(--muted)]">
            Stock leaves at FIFO landed cost. Cash received is not the same as revenue.
          </p>
        </div>
        <Link href="/sales" className="btn-ghost btn-sm">← Register</Link>
      </div>

      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>
      {task ? (
        <div className="ok-box">
          Prefilled from Tasker {task.taskNo} — nothing has been posted. Review the lines, then save the bill.
        </div>
      ) : null}

      <SaleForm
        clients={clients}
        accounts={accounts}
        drivers={drivers}
        bookings={bookings.map((b) => ({
          id: b.id,
          bookingNo: b.bookingNo,
          clientId: b.clientId,
          totalPaisa: b.totalPaisa,
          advancePaisa: b.advancePaisa,
          deliveredPaisa: b.deliveredPaisa,
          items: b.items.map((i) => ({ materialId: i.materialId, qtyMicro: i.qtyMicro, unit: i.unit, ratePaisa: i.ratePaisa, allocatedMicro: i.allocatedMicro })),
        }))}
        materials={materials.map((m) => ({
          id: m.id, name: m.name, unit: m.unit, ratePaisa: m.defaultRatePaisa,
          isBagConvertible: m.isBagConvertible, kgPerBag: m.kgPerBag,
          stockUnitBalances: stockByMat.get(String(m.id)) ?? [],
        }))}
        services={services}
        today={dateInput(new Date())}
        settings={{
          address: settings?.address ?? "",
          phone: settings?.phone ?? "",
          allowNegative: settings?.allowNegativeStock ?? false,
        }}
        defaultClientId={draftValues.clientId || searchParams.clientId || ""}
        defaultBookingId={draftValues.bookingId || searchParams.bookingId || ""}
        defaultCategory={draftValues.category}
        defaultDate={draftValues.date}
        defaultDiscount={draftValues.discount}
        defaultFreight={draftValues.freight}
        defaultPaid={draftValues.paidNow}
        defaultNotes={draftValues.notes}
        draftId={draft?.id}
        draftKey={draft?.key || `draft-${randomUUID()}`}
        preselected={preselected}
      />
    </div>
  );
}
