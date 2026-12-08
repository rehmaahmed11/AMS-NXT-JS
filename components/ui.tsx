"use client";

import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";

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
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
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
      {hint ? <p className="mt-1 text-[11px] text-[#8a857d]">{hint}</p> : null}
    </div>
  );
}

export function Banner({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  if (!children) return null;
  return <div className={kind === "error" ? "error-box" : "ok-box"}>{children}</div>;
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
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (open) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8">
      <div
        className={`card w-full ${wide ? "max-w-4xl" : "max-w-lg"} shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e5e2db] px-5 py-3">
          <h3 className="text-sm font-bold">{title}</h3>
          <button onClick={onClose} className="rounded p-1 text-[#8a857d] hover:bg-[#f4f2ee]">
            ✕
          </button>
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
        className="input pl-8"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#a8a29a]">
        ⌕
      </span>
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
    <div className="flex flex-wrap gap-1 border-b border-[#e5e2db]">
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Link
            key={t.key}
            href={`${base}${base.includes("?") ? "&" : "?"}tab=${t.key}`}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition ${
              on
                ? "border-[#bf4726] text-[#bf4726]"
                : "border-transparent text-[#6f6a62] hover:text-[#1c1a17]"
            }`}
          >
            {t.label}
            {typeof t.count === "number" ? (
              <span className="ml-1.5 rounded-full bg-[#f0eeea] px-1.5 py-0.5 text-[11px] text-[#5d5851]">
                {t.count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}

export function Money({ paisa, className = "" }: { paisa: number; className?: string }) {
  const v = Math.trunc(paisa || 0);
  const neg = v < 0;
  const abs = Math.abs(v);
  const r = Math.floor(abs / 100);
  const c = abs % 100;
  return (
    <span className={`tabular-nums ${neg ? "text-[#a3231a]" : ""} ${className}`}>
      {neg ? "−" : ""}
      {r.toLocaleString("en-PK")}.{String(c).padStart(2, "0")}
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
      {children}
    </form>
  );
}
