import { toPaisa, mulPaisa } from "./money";
import { toMicro } from "./units";

export type ParsedLine = {
  materialId: number | null;
  description: string;
  isService: boolean;
  qtyMicro: number;
  unit: string;
  ratePaisa: number;
  amountPaisa: number;
};

/** Parse the JSON payload posted by LineEditor into validated lines. */
export function parseLines(raw: FormDataEntryValue | null): ParsedLine[] {
  let arr: unknown = [];
  try {
    arr = JSON.parse(String(raw ?? "[]"));
  } catch {
    throw new Error("Could not read the item lines. Reload and try again.");
  }
  if (!Array.isArray(arr)) return [];

  const out: ParsedLine[] = [];
  for (const row of arr as Record<string, unknown>[]) {
    const qtyMicro = toMicro(String(row.qty ?? ""));
    const ratePaisa = toPaisa(String(row.rate ?? ""));
    const materialId = row.materialId ? Number(row.materialId) : null;
    const isService = !!row.isService;
    const description = String(row.description ?? "").trim();

    if (isService && !description) continue;
    if (!materialId && !isService) continue;
    if (!qtyMicro || !ratePaisa) continue;

    out.push({
      materialId,
      description,
      isService,
      qtyMicro,
      unit: String(row.unit ?? "KG"),
      ratePaisa,
      amountPaisa: mulPaisa(ratePaisa, qtyMicro),
    });
  }
  return out;
}
