import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { dateInput } from "@/lib/helpers";
import { Banner } from "@/components/ui";
import SaleForm from "./SaleForm";

export const dynamic = "force-dynamic";

export default async function NewSalePage({
  searchParams,
}: { searchParams: { clientId?: string; bookingId?: string; error?: string; taskId?: string } }) {
  await pageUser("sales");

  const [clients, materials, accounts, drivers, bookings, moves, services, settings, task] =
    await Promise.all([
      prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.material.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.account.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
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

  const preselected = task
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
          <h1 className="text-lg font-bold tracking-tight">New sale</h1>
          <p className="text-[13px] text-[#6f6a62]">
            Stock leaves at FIFO landed cost. Cash received is not the same as revenue.
          </p>
        </div>
        <Link href="/sales" className="btn-ghost btn-sm">← Register</Link>
      </div>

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
        defaultClientId={searchParams.clientId ?? ""}
        defaultBookingId={searchParams.bookingId ?? ""}
        preselected={preselected}
      />
    </div>
  );
}
