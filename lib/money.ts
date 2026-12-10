// Money is stored as integer paisa. 1 PKR = 100 paisa.
// All rounding is half-up to 2 decimals, applied at the boundary only.

export const PAISA = 100;

/** Parse user text ("1,234.565") into paisa, half-up on the 2nd decimal. */
export function toPaisa(input: string | number | null | undefined): number {
  if (input === null || input === undefined || input === "") return 0;
  const raw = String(input).replace(/,/g, "").replace(/[^\d.\-]/g, "").trim();
  if (raw === "" || raw === "-" || raw === ".") return 0;
  const neg = raw.startsWith("-");
  const body = neg ? raw.slice(1) : raw;
  const [intPart, fracPart = ""] = body.split(".");
  const int = BigInt(intPart || "0");
  // keep 3 digits of the fraction, round the 3rd into the 2nd
  const frac3 = (fracPart + "000").slice(0, 3);
  let cents = int * 100n + BigInt(frac3.slice(0, 2) || "0");
  if (Number(frac3[2] || "0") >= 5) cents += 1n;
  const value = Number(cents);
  return neg ? -value : value;
}

/** Render paisa as "12,345.67". */
export function fmtPaisa(paisa: number | null | undefined): string {
  const v = Math.trunc(Number(paisa ?? 0));
  const neg = v < 0;
  const abs = Math.abs(v);
  const rupees = Math.floor(abs / PAISA);
  const cents = abs % PAISA;
  const grouped = rupees.toLocaleString("en-PK", { maximumFractionDigits: 0 });
  return `${neg ? "-" : ""}${grouped}.${String(cents).padStart(2, "0")}`;
}

/** "Rs 12,345.67" */
export function money(paisa: number | null | undefined): string {
  const v = Math.trunc(Number(paisa ?? 0));
  return `${v < 0 ? "-Rs " : "Rs "}${fmtPaisa(Math.abs(v))}`;
}

/** Multiply a paisa rate by a quantity expressed in micro-units, half-up. */
export function mulPaisa(ratePaisa: number, qtyMicro: number): number {
  // ratePaisa * qtyMicro / 1_000_000, half-up
  const n = BigInt(Math.trunc(ratePaisa)) * BigInt(Math.trunc(qtyMicro));
  const MICRO = 1_000_000n;
  const neg = n < 0n;
  const a = neg ? -n : n;
  let q = a / MICRO;
  if ((a % MICRO) * 2n >= MICRO) q += 1n;
  return Number(neg ? -q : q);
}

/** Divide paisa by an integer quantity (micro) to get a per-unit rate, half-up. */
export function rateFromAmount(amountPaisa: number, qtyMicro: number): number {
  if (!qtyMicro) return 0;
  const n = BigInt(Math.trunc(amountPaisa)) * 1_000_000n;
  const d = BigInt(Math.trunc(qtyMicro));
  const neg = n < 0n;
  const a = neg ? -n : n;
  let q = a / d;
  if ((a % d) * 2n >= d) q += 1n;
  return Number(neg ? -q : q);
}

/** Allocate a paisa total across weights so the parts sum exactly to the total. */
export function allocateProportionally(totalPaisa: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const out = weights.map((w) => Math.floor((totalPaisa * w) / sum));
  let rem = totalPaisa - out.reduce((a, b) => a + b, 0);
  // push the remainder onto the largest weights first
  const order = weights
    .map((w, i) => ({ w, i }))
    .sort((a, b) => b.w - a.w)
    .map((x) => x.i);
  let k = 0;
  while (rem !== 0 && order.length) {
    const i = order[k % order.length];
    const step = rem > 0 ? 1 : -1;
    out[i] += step;
    rem -= step;
    k++;
  }
  return out;
}

/** Prorate a paisa total by an integer part/whole ratio, half-up. */
export function proratePaisa(totalPaisa: number, part: number, whole: number): number {
  if (!whole || !part) return 0;
  const n = BigInt(Math.trunc(totalPaisa)) * BigInt(Math.trunc(part));
  const d = BigInt(Math.trunc(whole));
  const neg = n < 0n;
  const a = neg ? -n : n;
  let q = a / d;
  if ((a % d) * 2n >= d) q += 1n;
  return Number(neg ? -q : q);
}

export function sumPaisa(values: number[]): number {
  return values.reduce((a, b) => a + Math.trunc(b || 0), 0);
}

export function pct(part: number, whole: number): number {
  if (!whole) return 0;
  return Math.round((part / whole) * 10000) / 100;
}
