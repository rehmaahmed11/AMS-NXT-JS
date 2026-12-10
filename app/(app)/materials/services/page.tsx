import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageUser } from "@/lib/guard";
import { fmtPaisa } from "@/lib/money";
import { Banner } from "@/components/ui";
import { saveService, toggleService } from "../actions";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function ServicesPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  await pageUser("materials");
  const services = await prisma.service.findMany({ orderBy: { name: "asc" } });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Non-stock services</h1>
          <p className="text-[13px] text-[var(--muted)]">Services can be billed and booked but never received, counted or converted as stock.</p>
        </div>
        <Link href="/materials" className="btn-ghost btn-sm">← Materials</Link>
      </div>
      <Banner kind="ok">{searchParams.ok}</Banner>
      <Banner kind="error">{searchParams.error}</Banner>

      <form action={saveService} className="card flex flex-wrap gap-2 p-3">
      <CsrfInput />
        <input name="name" className="input flex-1" placeholder="Service name" required />
        <input name="rate" className="input num w-32" inputMode="decimal" placeholder="Rate" />
        <button className="btn-primary whitespace-nowrap">Add service</button>
      </form>

      <div className="card">
        <table className="table">
          <thead><tr><th>Service</th><th className="num">Rate</th><th>Status</th><th /></tr></thead>
          <tbody>
            {services.map((s) => (
              <tr key={s.id}>
                <td className="font-medium">{s.name}</td>
                <td className="num">{fmtPaisa(s.ratePaisa)}</td>
                <td>{s.isActive ? <span className="badge-green">Active</span> : <span className="badge-gray">Suspended</span>}</td>
                <td className="text-right">
                  <form action={toggleService}>
      <CsrfInput />
                    <input type="hidden" name="id" value={s.id} />
                    <button className="btn-ghost btn-sm">{s.isActive ? "Suspend" : "Restore"}</button>
                  </form>
                </td>
              </tr>
            ))}
            {services.length === 0 ? <tr><td colSpan={4}><div className="empty">No services yet</div></td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
