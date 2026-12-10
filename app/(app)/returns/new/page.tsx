import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { dateInput } from "@/lib/helpers";
import { Banner } from "@/components/ui";
import ReturnForm from "./ReturnForm";

export const dynamic = "force-dynamic";

export default async function NewReturn({ searchParams }: { searchParams: { error?: string } }) {
  await pageUser("returns");
  const [clients, materials, accounts, sales, services] = await Promise.all([
    prisma.client.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.material.findMany({ where: { isActive: true, isService: false }, orderBy: { name: "asc" } }),
    prisma.account.findMany({ where: { isActive: true, role: "OPERATING" }, orderBy: { name: "asc" } }),
    prisma.directSale.findMany({ where: { isVoid: false }, orderBy: { date: "desc" }, take: 100, select: { id: true, billNo: true, clientId: true, clientName: true } }),
    prisma.service.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Record a return</h1>
          <p className="text-[13px] text-[var(--muted)]">
            Return credit, stock coming back and a cash refund are three separate effects.
          </p>
        </div>
        <Link href="/returns" className="btn-ghost btn-sm">← Returns</Link>
      </div>
      <Banner kind="error">{searchParams.error}</Banner>
      <ReturnForm
        clients={clients}
        accounts={accounts}
        sales={sales}
        services={services}
        materials={materials.map((m) => ({ id: m.id, name: m.name, unit: m.unit, ratePaisa: m.defaultRatePaisa, isBagConvertible: m.isBagConvertible, kgPerBag: m.kgPerBag }))}
        today={dateInput(new Date())}
      />
    </div>
  );
}
