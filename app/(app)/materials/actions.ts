"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { toMicro } from "@/lib/units";
import { str, bool, int, isNextRedirect } from "@/lib/helpers";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

export async function saveMaterial(fd: FormData) {
  let user;
  try { user = await writeUser("materials", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/materials", "error", (e as Error).message); }

  const id = Number(fd.get("id") || 0);
  const name = str(fd, "name");
  const unit = str(fd, "unit", "KG");
  if (!name) back("/materials", "error", "Material name is required.");
  if (!["KG", "BAGS", "TONS", "PCS"].includes(unit)) back("/materials", "error", "Choose a valid unit.");

  const data = {
    name,
    unit,
    categoryId: Number(fd.get("categoryId") || 0) || null,
    defaultRatePaisa: toPaisa(str(fd, "defaultRate")),
    isBagConvertible: bool(fd, "isBagConvertible"),
    kgPerBag: int(fd, "kgPerBag", 50) || 50,
    minStockMicro: toMicro(str(fd, "minStock")),
    isActive: fd.get("isActive") === null ? true : bool(fd, "isActive"),
    isService: bool(fd, "isService"),
    sourceMaterialId: int(fd, "sourceMaterialId") || null,
  };
  if (data.isService) back("/materials", "error", "Use the Services catalogue for non-stock services.");
  if (data.sourceMaterialId === id) back("/materials", "error", "A material cannot be its own open-cement output.");
  if (data.sourceMaterialId) {
    const source = await prisma.material.findUnique({ where: { id: data.sourceMaterialId } });
    if (!source || source.isService || !source.isActive || source.unit !== "KG")
      back("/materials", "error", "The open-cement output must be an active KG stock material.");
  }
  if (data.isBagConvertible && !data.sourceMaterialId)
    back("/materials", "error", "Link an active KG open-cement material before enabling bag conversion.");

  const dup = await prisma.material.findFirst({ where: { name, id: { not: id || undefined } } });
  if (dup) back("/materials", "error", `A material called "${name}" already exists.`);

  if (id) {
    await prisma.material.update({ where: { id }, data });
    await prisma.auditLog.create({ data: { username: user.username, module: "materials", action: "UPDATE", entityType: "Material", entityId: id, detail: JSON.stringify({ name }) } });
    revalidatePath("/materials");
    back("/materials", "ok", "Material updated.");
  }
  const c = await prisma.material.create({ data });
  await prisma.auditLog.create({ data: { username: user.username, module: "materials", action: "CREATE", entityType: "Material", entityId: c.id, detail: JSON.stringify({ name }) } });
  revalidatePath("/materials");
  back("/materials", "ok", "Material created.");
}

export async function toggleMaterial(fd: FormData) {
  let user;
  try { user = await writeUser("materials", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/materials", "error", (e as Error).message); }
  const id = Number(fd.get("id"));
  const m = await prisma.material.findUnique({ where: { id } });
  if (!m) back("/materials", "error", "Material not found.");
  await prisma.material.update({ where: { id }, data: { isActive: !m!.isActive } });
  await prisma.auditLog.create({ data: { username: user.username, module: "materials", action: m!.isActive ? "SUSPEND" : "RESTORE", entityType: "Material", entityId: id, detail: "{}" } });
  revalidatePath("/materials");
  back("/materials", "ok", m!.isActive ? `${m!.name} suspended.` : `${m!.name} restored.`);
}

export async function saveMaterialCategory(fd: FormData) {
  let user;
  try { user = await writeUser("materials", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/materials/categories", "error", (e as Error).message); }
  const name = str(fd, "name");
  if (!name) back("/materials/categories", "error", "Category name is required.");
  if (await prisma.materialCategory.findFirst({ where: { name } }))
    back("/materials/categories", "error", "That category already exists.");
  await prisma.materialCategory.create({ data: { name } });
  revalidatePath("/materials/categories");
  back("/materials/categories", "ok", "Category added.");
}

export async function saveService(fd: FormData) {
  let user;
  try { user = await writeUser("materials", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/materials/services", "error", (e as Error).message); }
  const id = Number(fd.get("id") || 0);
  const name = str(fd, "name");
  if (!name) back("/materials/services", "error", "Service name is required.");
  const rate = toPaisa(str(fd, "rate"));
  if (id) await prisma.service.update({ where: { id }, data: { name, ratePaisa: rate } });
  else await prisma.service.create({ data: { name, ratePaisa: rate } });
  revalidatePath("/materials/services");
  back("/materials/services", "ok", id ? "Service updated." : "Service added.");
}

export async function toggleService(fd: FormData) {
  try { await writeUser("materials", fd); } catch (e) { if (isNextRedirect(e)) throw e; back("/materials/services", "error", (e as Error).message); }
  const id = Number(fd.get("id"));
  const s = await prisma.service.findUnique({ where: { id } });
  if (!s) back("/materials/services", "error", "Service not found.");
  await prisma.service.update({ where: { id }, data: { isActive: !s!.isActive } });
  revalidatePath("/materials/services");
  back("/materials/services", "ok", s!.isActive ? "Service suspended." : "Service restored.");
}
