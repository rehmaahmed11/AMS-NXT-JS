import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LogOut, ShieldX } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import CsrfInput from "@/components/CsrfInput";

export const dynamic = "force-dynamic";

export default async function NoAccessPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-[65vh] items-center justify-center py-10">
      <div className="w-full max-w-lg text-center">
        <span className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--line)] bg-white text-[var(--warning)] shadow-sm"><ShieldX size={25} strokeWidth={1.7} /></span>
        <div className="text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--warning)]">Access restricted</div>
        <h1 className="mt-2 text-[28px] font-semibold tracking-[-.04em]">This area isn&apos;t available to your account</h1>
        <p className="mx-auto mt-3 max-w-md text-[13px] leading-6 text-[var(--muted)]">
          You&apos;re signed in as {user.fullName}, but your role doesn&apos;t include this module. Ask an administrator to review your permissions if you need access.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn-primary"><ArrowLeft size={15} /> Back to dashboard</Link>
          <form action="/api/logout" method="post"><CsrfInput /><button className="btn-ghost"><LogOut size={15} /> Switch account</button></form>
        </div>
      </div>
    </div>
  );
}
