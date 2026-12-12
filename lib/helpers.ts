import { cookies } from "next/headers";
import { CSRF_COOKIE } from "./auth";

/** Parse a date-only form field as Pakistan local midnight. */
export function parseDate(v: FormDataEntryValue | null, fallback = new Date()): Date {
  const s = String(v || "").trim();
  if (!s) return fallback;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
  const d = new Date(s);
  return isNaN(d.getTime()) ? fallback : d;
}

export function dateInput(d: Date | null | undefined): string {
  if (!d) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function dateLabel(d: Date | null | undefined): string {
  if (!d) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function str(fd: FormData, key: string, fallback = ""): string {
  const v = fd.get(key);
  return v === null ? fallback : String(v).trim();
}

export function int(fd: FormData, key: string, fallback = 0): number {
  const v = Number(String(fd.get(key) ?? "").replace(/,/g, ""));
  return Number.isFinite(v) ? Math.trunc(v) : fallback;
}

export function bool(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === "on" || v === "1" || v === "true";
}

export function csrf(): string {
  return cookies().get(CSRF_COOKIE)?.value || "";
}

/** Build a redirect target with a flash message in the query string. */
export function flashUrl(path: string, kind: "ok" | "error", msg: string): string {
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}${kind}=${encodeURIComponent(msg)}`;
}

export function paginate<T>(rows: T[], page: number, per = 25) {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / per));
  const p = Math.min(Math.max(1, page), pages);
  return {
    rows: rows.slice((p - 1) * per, p * per),
    page: p,
    pages,
    total,
    per,
  };
}

/** Next.js redirect() errors must escape catch blocks — otherwise back() redirects are swallowed and turned into error messages. */
export function isNextRedirect(e: unknown): boolean {
  return typeof e === "object" && e !== null && String((e as { digest?: unknown }).digest ?? "").startsWith("NEXT_REDIRECT");
}
