"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { toPaisa } from "@/lib/money";
import { parseDate, str, bool, isNextRedirect } from "@/lib/helpers";

function back(path: string, kind: "ok" | "error", msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
}

export async function saveSupplier(fd: FormData) {
  let user;
  try { user = await writeUser("suppliers", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/suppliers", "error", (e as Error).message); }

  const id = Number(fd.get("id") || 0);
  const name = str(fd, "name");
  if (name.length < 2) back(id ? `/suppliers/${id}` : "/suppliers/new", "error", "Supplier name is required.");

  const data = {
    name,
    phone: str(fd, "phone"),
    address: str(fd, "address"),
    notes: str(fd, "notes"),
    openingBalancePaisa: toPaisa(str(fd, "openingBalance")),
    openingBalanceDate: str(fd, "openingBalance") ? parseDate(fd.get("openingBalanceDate")) : null,
    isActive: fd.get("isActive") === null ? true : bool(fd, "isActive"),
  };

  if (id) {
    await prisma.supplier.update({ where: { id }, data });
    await prisma.auditLog.create({ data: { username: user.username, module: "suppliers", action: "UPDATE", entityType: "Supplier", entityId: id, detail: JSON.stringify({ name }) } });
    revalidatePath("/suppliers");
    back(`/suppliers/${id}`, "ok", "Supplier updated.");
  }
  const c = await prisma.supplier.create({ data: { ...data, createdBy: user.username } });
  await prisma.auditLog.create({ data: { username: user.username, module: "suppliers", action: "CREATE", entityType: "Supplier", entityId: c.id, detail: JSON.stringify({ name }) } });
  revalidatePath("/suppliers");
  back(`/suppliers/${c.id}`, "ok", "Supplier created.");
}

export async function toggleSupplier(fd: FormData) {
  let user;
  try { user = await writeUser("suppliers", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/suppliers", "error", (e as Error).message); }
  const id = Number(fd.get("id"));
  const s = await prisma.supplier.findUnique({ where: { id } });
  if (!s) back("/suppliers", "error", "Supplier not found.");
  await prisma.supplier.update({ where: { id }, data: { isActive: !s!.isActive } });
  await prisma.auditLog.create({ data: { username: user.username, module: "suppliers", action: s!.isActive ? "SUSPEND" : "RESTORE", entityType: "Supplier", entityId: id, detail: "{}" } });
  revalidatePath("/suppliers");
  back("/suppliers", "ok", s!.isActive ? `${s!.name} suspended.` : `${s!.name} restored.`);
}
