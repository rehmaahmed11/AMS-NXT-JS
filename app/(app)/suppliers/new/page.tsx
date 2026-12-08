import Link from "next/link";
import { pageUser } from "@/lib/guard";
import { dateInput } from "@/lib/helpers";
import { saveSupplier } from "../actions";
import SupplierForm from "../SupplierForm";

export const dynamic = "force-dynamic";

export default async function NewSupplier() {
  await pageUser("suppliers");
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold tracking-tight">New supplier</h1>
        <Link href="/suppliers" className="btn-ghost">← Back</Link>
      </div>
      <SupplierForm action={saveSupplier} today={dateInput(new Date())} initial={{ isActive: true }} />
    </div>
  );
}
