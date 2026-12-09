import Link from "next/link";
import { ArrowUpRight, Check, Layers3, ShieldCheck } from "lucide-react";
import { PasswordInput } from "./PasswordInput";

export function AuthShell({
  children, mode, company = "Fazal Building Materials", setupAvailable = false,
}: {
  children: React.ReactNode;
  mode: "login" | "setup";
  company?: string;
  setupAvailable?: boolean;
}) {
  const setup = mode === "setup";
  return (
    <div className="grid min-h-screen bg-[var(--canvas)] lg:grid-cols-[1.05fr_1fr]">
      <section className="auth-panel relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col xl:p-14">
        <div className="auth-grid pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -right-24 top-1/3 h-[420px] w-[420px] rounded-full border border-white/[.06]" />
        <div className="pointer-events-none absolute -right-6 top-1/3 h-[300px] w-[300px] rounded-full border border-white/[.06]" />
        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d9b777] text-[#18231f]"><Layers3 size={21} strokeWidth={2} /></span>
          <div>
            <div className="text-[15px] font-semibold tracking-tight">{company}</div>
            <div className="text-[10px] font-medium uppercase tracking-[.18em] text-[#8ba398]">AMS · Operations suite</div>
          </div>
        </div>

        <div className="relative my-auto max-w-[520px] py-12">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.055] px-3 py-1.5 text-[11px] font-medium text-[#b7cbc1]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#d9b777]" /> Built for the everyday operation
          </div>
          <h2 className="max-w-[460px] text-[clamp(34px,3.5vw,48px)] font-semibold leading-[1.08] tracking-[-.045em]">
            Every bill. Every stock movement. One clear picture.
          </h2>
          <p className="mt-5 max-w-[420px] text-[14px] leading-7 text-[#9fb4aa]">
            Sales, receiving, inventory and collections—connected in a calm workspace designed for fast, confident decisions.
          </p>

          <div className="mt-10 grid max-w-[440px] grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10">
            {[
              ["Sales", "From bill to balance"], ["Inventory", "FIFO you can trust"], ["Finance", "Cash, clearly tracked"],
            ].map(([title, text]) => (
              <div key={title} className="bg-[#14211c]/90 p-4">
                <div className="text-[12px] font-semibold text-[#e1eae5]">{title}</div>
                <div className="mt-1.5 text-[10px] leading-4 text-[#829b8f]">{text}</div>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-[11px] text-[#a5bab0]">
            <span className="flex items-center gap-2"><Check size={14} className="text-[#d9b777]" /> Role-based access</span>
            <span className="flex items-center gap-2"><Check size={14} className="text-[#d9b777]" /> Complete movement trail</span>
            <span className="flex items-center gap-2"><Check size={14} className="text-[#d9b777]" /> Print-ready documents</span>
          </div>
        </div>

        <div className="relative flex items-center justify-between border-t border-white/[.08] pt-6 text-[10px] text-[#718b7f]">
          <span className="flex items-center gap-2"><ShieldCheck size={14} /> Private workspace · Access controlled</span>
          <span>AMS v6</span>
        </div>
      </section>

      <section className="relative flex flex-col px-5 py-6 sm:px-10 lg:px-12 xl:px-20">
        <div className="flex items-center justify-between lg:justify-end">
          <Link href="/login" className="flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--sidebar)] text-[#d9b777]"><Layers3 size={19} /></span>
            <span className="text-[13px] font-bold tracking-tight">AMS</span>
          </Link>
          {setup ? (
            <Link href="/login" className="text-[12px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--brand)]">Already set up? Sign in <ArrowUpRight size={13} className="inline" /></Link>
          ) : setupAvailable ? (
            <Link href="/setup" className="text-[12px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--brand)]">Set up workspace <ArrowUpRight size={13} className="inline" /></Link>
          ) : (
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--muted)]"><ShieldCheck size={13} /> Access controlled</span>
          )}
        </div>

        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <div className="mb-8">
            <div className="mb-5 text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--brand)]">{setup ? "First-run setup" : "Secure sign in"}</div>
            <h1 className="text-[30px] font-semibold leading-tight tracking-[-.04em] text-[var(--ink)]">{setup ? "Set up your workspace" : "Welcome back"}</h1>
            <p className="mt-2.5 text-[13px] leading-6 text-[var(--muted)]">
              {setup ? "Create the root administrator account. This one-time step opens your AMS workspace." : `Sign in to continue to ${company}.`}
            </p>
          </div>
          <div className="card card-pad">{children}</div>
          <p className="mt-6 flex items-start gap-2 text-[11px] leading-5 text-[var(--faint)]">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" />
            {setup ? "Keep your administrator credentials private. Permissions can be managed after setup." : "Single-store deployment · Your business data stays private to this workspace."}
          </p>
        </div>

        <div className="flex items-center justify-between text-[10px] text-[var(--faint)]">
          <span>© {new Date().getFullYear()} AMS</span><span>Operations, in order.</span>
        </div>
      </section>
    </div>
  );
}

export { PasswordInput };
