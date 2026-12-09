import Link from "next/link";
import { ArrowLeft, Compass, Layers3 } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--canvas)] px-5 text-center">
      <Link href="/" className="mb-10 flex items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--sidebar)] text-[#d9b777]"><Layers3 size={19} /></span><span className="text-[14px] font-bold tracking-tight">AMS</span></Link>
      <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--line)] bg-white text-[var(--brand)] shadow-sm"><Compass size={22} /></span>
      <div className="text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--brand)]">Error 404</div>
      <h1 className="mt-2 text-[30px] font-semibold tracking-[-.04em]">This page isn&apos;t on the map</h1>
      <p className="mt-3 max-w-sm text-[13px] leading-6 text-[var(--muted)]">The page may have moved, or the link might be incomplete. Head back to your workspace to continue.</p>
      <Link href="/" className="btn-primary mt-7"><ArrowLeft size={15} /> Back to dashboard</Link>
    </div>
  );
}
