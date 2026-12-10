import { toPaisa, mulPaisa } from "./money";
import { toMicro } from "./units";

export type ParsedLine = {
  materialId: number | null;
  serviceId: number | null;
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
    const isService = !!row.isService;
    const rawMaterialId = row.materialId ? Number(row.materialId) : null;
    const rawServiceId = row.serviceId ? Number(row.serviceId) : null;
    const description = String(row.description ?? "").trim();

    // LineEditor uses positive material IDs for both material and service
    // catalog choices. serviceId identifies the non-stock catalog row.
    const materialId = isService ? null : rawMaterialId;
    const serviceId = isService ? rawServiceId : null;
    if (isService && !description && !serviceId) continue;
    if (!isService && !materialId) continue;
    if (qtyMicro <= 0) continue;
    if (ratePaisa < 0) throw new Error("Line rates cannot be negative.");
    if (!Number.isSafeInteger(qtyMicro) || !Number.isSafeInteger(ratePaisa)) throw new Error("A quantity or rate is too large.");
    if (!isService && !materialId) continue;

    out.push({
      materialId,
      serviceId,
      description,
      isService,
      qtyMicro,
      unit: isService ? "SERVICE" : String(row.unit ?? "KG"),
      ratePaisa,
      amountPaisa: mulPaisa(ratePaisa, qtyMicro),
    });
  }
  return out;
}
