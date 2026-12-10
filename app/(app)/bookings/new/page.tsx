import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { dateInput } from "@/lib/helpers";
import { Banner, Field, SubmitButton } from "@/components/ui";
import BookingForm from "./BookingForm";

export const dynamic = "force-dynamic";

export default async function NewBooking({ searchParams }: { searchParams: { error?: string } }) {
  await pageUser("bookings");
  const [clients, materials, accounts, services] = await Promise.all([
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.material.findMany({ where: { isActive: true, isService: false }, orderBy: { name: "asc" } }),
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.service.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">New booking</h1>
          <p className="text-[13px] text-[var(--muted)]">
            An advance is cash in and a liability. It is not revenue and it does not move stock.
          </p>
        </div>
        <Link href="/bookings" className="btn-ghost btn-sm">← Bookings</Link>
      </div>
      <Banner kind="error">{searchParams.error}</Banner>
      <BookingForm
        clients={clients}
        accounts={accounts}
        services={services}
        materials={materials.map((m) => ({ id: m.id, name: m.name, unit: m.unit, ratePaisa: m.defaultRatePaisa, isBagConvertible: m.isBagConvertible, kgPerBag: m.kgPerBag }))}
        today={dateInput(new Date())}
      />
    </div>
  );
}
