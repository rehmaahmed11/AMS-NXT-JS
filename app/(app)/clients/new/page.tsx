import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { dateInput } from "@/lib/helpers";
import { saveClient } from "../actions";
import ClientForm from "../ClientForm";

export const dynamic = "force-dynamic";

export default async function NewClientPage() {
  await pageUser("clients");
  const cats = await prisma.clientCategory.findMany({ orderBy: { name: "asc" } });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold tracking-tight">New client</h1>
        <Link href="/clients" className="btn-ghost">
          ← Back
        </Link>
      </div>
      <ClientForm
        action={saveClient}
        cats={cats}
        today={dateInput(new Date())}
        initial={{ isActive: true, isOpenKhata: false }}
      />
    </div>
  );
}
