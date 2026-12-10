"use client";

import { useFormStatus } from "react-dom";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import CsrfInput from "@/components/CsrfInput";
export function SubmitButton({
  children,
  className = "btn-primary",
  pendingText = "Saving…",
  confirm,
}: {
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-busy={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? <Loader2 size={15} className="animate-spin" /> : null}
      {pending ? pendingText : children}
    </button>
  );
}

export function Field({
  label,
  children,
  hint,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {hint ? <p className="mt-1.5 text-[11px] leading-4 text-[var(--muted)]">{hint}</p> : null}
    </div>
  );
}

export function Banner({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  if (!children) return null;
  const Icon = kind === "error" ? AlertCircle : CheckCircle2;
  return (
    <div className={kind === "error" ? "error-box" : "ok-box"} role={kind === "error" ? "alert" : "status"}>
      <Icon size={16} className="mt-0.5 shrink-0" />{children}
    </div>
  );
}

export function Badge({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={`badge-${tone}`}>{children}</span>;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]');
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    }
    if (open) {
      document.addEventListener("keydown", onKey);
      const previous = document.activeElement as HTMLElement | null;
      document.body.style.overflow = "hidden";
      closeRef.current?.focus();
      return () => {
        document.removeEventListener("keydown", onKey);
        document.body.style.overflow = "";
        previous?.focus();
      };
    }
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0b1512]/50 p-4 backdrop-blur-[2px] sm:p-8" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`card w-full shadow-2xl ${wide ? "max-w-4xl" : "max-w-lg"}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h3 className="text-[14px] font-semibold tracking-tight">{title}</h3>
          <button ref={closeRef} onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]" aria-label="Close dialog"><X size={16} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder = "Search…",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <input
        className="input pl-9"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]" />
      {value ? <button type="button" onClick={() => onChange("")} className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-[var(--muted)] hover:bg-[var(--surface-sunken)]" aria-label="Clear search"><X size={13} /></button> : null}
    </div>
  );
}

/** Debounced search input that pushes to the URL query. */
export function UrlSearch({ initial = "", param = "q" }: { initial?: string; param?: string }) {
  const [v, setV] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const url = new URL(window.location.href);
      if (v) url.searchParams.set(param, v);
      else url.searchParams.delete(param);
      window.location.href = url.toString();
    }, 400);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  return <SearchBox value={v} onChange={setV} />;
}

export function Tabs({
  tabs,
  active,
  base,
}: {
  tabs: { key: string; label: string; count?: number }[];
  active: string;
  base: string;
}) {
  return (
    <nav aria-label="Record views" className="flex flex-wrap gap-1 overflow-x-auto border-b border-[var(--line)]">
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={`${base}${base.includes("?") ? "&" : "?"}tab=${tab.key}`}
            aria-current={on ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-[12px] font-semibold transition-colors ${on ? "border-[var(--brand)] text-[var(--brand)]" : "border-transparent text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"}`}
          >
            {tab.label}
            {typeof tab.count === "number" ? <span className="ml-1.5 rounded-full bg-[var(--surface-sunken)] px-1.5 py-0.5 text-[10px] text-[var(--muted)]">{tab.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function Money({ paisa, className = "" }: { paisa: number; className?: string }) {
  const v = Math.trunc(paisa || 0);
  const neg = v < 0;
  const abs = Math.abs(v);
  const r = Math.floor(abs / 100);
  const c = abs % 100;
  return (
    <span className={`tabular-nums ${neg ? "text-[var(--danger)]" : ""} ${className}`}>
      {neg ? "−" : ""}{r.toLocaleString("en-PK")}.{String(c).padStart(2, "0")}
    </span>
  );
}

export function ConfirmForm({
  action,
  message,
  children,
  className = "",
}: {
  action: (fd: FormData) => void | Promise<void>;
  message: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      <CsrfInput />
      {children}
    </form>
  );
}
