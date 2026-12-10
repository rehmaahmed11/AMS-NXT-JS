import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { bootstrapAdmin } from "../login/actions";
import { AuthShell, PasswordInput } from "@/components/AuthShell";
import { AlertCircle, ShieldCheck } from "lucide-react";

import CsrfInput from "@/components/CsrfInput";
export const dynamic = "force-dynamic";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const count = await prisma.user.count();
  if (count > 0) redirect("/login");

  return (
    <AuthShell mode="setup">
      {searchParams.error ? <div className="error-box mb-5"><AlertCircle size={16} className="mt-0.5 shrink-0" />{searchParams.error}</div> : null}
      <form action={bootstrapAdmin} className="space-y-4">
      <CsrfInput />
        <div>
          <label htmlFor="fullName" className="label">Full name</label>
          <input id="fullName" name="fullName" className="input" placeholder="e.g. Fazal Ahmed" autoComplete="name" required />
        </div>
        <div>
          <label htmlFor="username" className="label">Username</label>
          <input id="username" name="username" className="input" placeholder="admin" autoComplete="username" required />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <PasswordInput minLength={6} autoComplete="new-password" />
          <p className="mt-1.5 text-[11px] text-[var(--muted)]">Use at least 6 characters. Choose something only you know.</p>
        </div>
        <button type="submit" className="btn-primary mt-2 w-full"><ShieldCheck size={16} /> Create administrator account</button>
      </form>
    </AuthShell>
  );
}
