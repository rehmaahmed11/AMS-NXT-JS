// Quantities are stored as integer micro-units: 1 unit = 1_000_000 micro.
// Units are separate dimensions — bags, KG, tons and pieces must never be
// summed into one misleading total (PRD §6 rule 8).

export const MICRO = 1_000_000;

export const UNITS = ["KG", "BAGS", "TONS", "PCS"] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_LABEL: Record<string, string> = {
  KG: "KG",
  BAGS: "Bags",
  TONS: "Tons",
  PCS: "Pcs",
};

/** Parse "1,250.5" bags into micro-units, up to 6 decimal places. */
export function toMicro(input: string | number | null | undefined): number {
  if (input === null || input === undefined || input === "") return 0;
  const raw = String(input).replace(/,/g, "").replace(/[^\d.\-]/g, "").trim();
  if (raw === "" || raw === "-" || raw === ".") return 0;
  const neg = raw.startsWith("-");
  const body = neg ? raw.slice(1) : raw;
  const [intPart, fracPart = ""] = body.split(".");
  const frac6 = (fracPart + "000000").slice(0, 6);
  const v = BigInt(intPart || "0") * 1000000n + BigInt(frac6 || "0");
  const num = Number(v);
  return neg ? -num : num;
}

/** Render micro-units, trimming trailing zeros to at most 6 dp. */
export function fmtMicro(micro: number | null | undefined, unit?: string): string {
  const v = Math.trunc(Number(micro ?? 0));
  const neg = v < 0;
  const abs = Math.abs(v);
  const whole = Math.floor(abs / MICRO);
  const frac = abs % MICRO;
  let s = whole.toLocaleString("en-PK", { maximumFractionDigits: 0 });
  if (frac > 0) {
    s += "." + String(frac + MICRO).slice(1).replace(/0+$/, "");
  }
  return (neg ? "-" : "") + s + (unit ? " " + (UNIT_LABEL[unit] ?? unit) : "");
}

export function microToNumber(micro: number): number {
  return Math.trunc(micro) / MICRO;
}

export function numberToMicro(n: number): number {
  return Math.round(n * MICRO);
}

/** Largest-remainder allocation for integer micro quantities. */
export function allocateMicro(totalMicro: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + Math.max(0, Math.trunc(b)), 0);
  if (sum <= 0) return weights.map(() => 0);
  const safeTotal = Math.max(0, Math.trunc(totalMicro));
  const out = weights.map((w) => Math.floor((safeTotal * Math.max(0, Math.trunc(w))) / sum));
  let remaining = safeTotal - out.reduce((a, b) => a + b, 0);
  const order = weights
    .map((w, i) => ({ i, remainder: (safeTotal * Math.max(0, Math.trunc(w))) % sum }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  let k = 0;
  while (remaining > 0 && order.length) {
    out[order[k % order.length].i] += 1;
    remaining -= 1;
    k += 1;
  }
  return out;
}

/**
 * Cement bag -> open cement conversion. Cost must be conserved exactly:
 * the KG layer inherits the full cost of the bags consumed.
 */
export function bagToKg(bagsMicro: number, kgPerBag: number): number {
  return Math.round((bagsMicro * kgPerBag * MICRO) / MICRO);
}

export function unitFamily(unit: string): string {
  // KG and TONS are both weight but remain separate dimensions in totals.
  return unit;
}
