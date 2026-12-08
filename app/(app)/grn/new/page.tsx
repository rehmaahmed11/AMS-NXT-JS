import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { dateInput } from "@/lib/helpers";
import { Banner, Field } from "@/components/ui";
import GrnForm from "./GrnForm";

export const dynamic = "force-dynamic";

export default async function NewGrnPage({
  searchParams,
}: { searchParams: { supplierId?: string; error?: string } }) {
  await pageUser("grn");
  const [suppliers, materials, accounts, moves] = await Promise.all([
    prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.material.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.account.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.stockMovement.findMany({ select: { materialId: true, unit: true, qtyMicro: true } }),
  ]);

  const stockByMat = new Map<string, { unit: string; qtyMicro: number }[]>();
  for (const m of moves) {
    const arr = stockByMat.get(String(m.materialId)) ?? [];
    const found = arr.find((x) => x.unit === m.unit);
    if (found) found.qtyMicro += m.qtyMicro;
    else arr.push({ unit: m.unit, qtyMicro: m.qtyMicro });
    stockByMat.set(String(m.materialId), arr);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight">Receive goods (GRN)</h1>
          <p className="text-[13px] text-[#6f6a62]">
            Receiving goods never pays the supplier — settlement happens in Accounts.
          </p>
        </div>
        <Link href="/grn" className="btn-ghost btn-sm">← GRNs</Link>
      </div>

      <Banner kind="error">{searchParams.error}</Banner>

      <GrnForm
        suppliers={suppliers}
        accounts={accounts}
        today={dateInput(new Date())}
        defaultSupplierId={searchParams.supplierId ?? ""}
        materials={materials.map((m) => ({
          id: m.id,
          name: m.name,
          unit: m.unit,
          ratePaisa: m.defaultRatePaisa,
          isBagConvertible: m.isBagConvertible,
          kgPerBag: m.kgPerBag,
          stockUnitBalances: stockByMat.get(String(m.id)) ?? [],
        }))}
      />
    </div>
  );
}
