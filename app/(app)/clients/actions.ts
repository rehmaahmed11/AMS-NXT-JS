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

export async function saveClient(fd: FormData) {
  let user;
  try {
    user = await writeUser("clients", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/clients", "error", (e as Error).message);
  }

  const id = Number(fd.get("id") || 0);
  const name = str(fd, "name");
  if (name.length < 2) back(id ? `/clients/${id}` : "/clients/new", "error", "Client name is required.");

  const phone = str(fd, "phone");
  if (phone && (await prisma.client.count({ where: { phone, id: { not: id || undefined } } }))) {
    const dup = await prisma.client.findFirst({ where: { phone, id: { not: id || undefined } } });
    back(id ? `/clients/${id}` : "/clients/new", "error", `That phone number already belongs to ${dup?.name}.`);
  }

  const data = {
    name,
    phone,
    phone2: str(fd, "phone2"),
    address: str(fd, "address"),
    notes: str(fd, "notes"),
    categoryId: Number(fd.get("categoryId") || 0) || null,
    openingBalancePaisa: toPaisa(str(fd, "openingBalance")),
    openingBalanceDate: str(fd, "openingBalance") ? parseDate(fd.get("openingBalanceDate")) : null,
    isOpenKhata: bool(fd, "isOpenKhata"),
    isActive: fd.get("isActive") === null ? true : bool(fd, "isActive"),
  };

  if (id) {
    await prisma.client.update({ where: { id }, data });
    await prisma.auditLog.create({
      data: { username: user.username, module: "clients", action: "UPDATE", entityType: "Client", entityId: id, detail: JSON.stringify({ name }) },
    });
    revalidatePath("/clients");
    back(`/clients/${id}`, "ok", "Client updated.");
  }

  const created = await prisma.client.create({ data: { ...data, createdBy: user.username } });
  await prisma.auditLog.create({
    data: { username: user.username, module: "clients", action: "CREATE", entityType: "Client", entityId: created.id, detail: JSON.stringify({ name }) },
  });
  revalidatePath("/clients");
  back(`/clients/${created.id}`, "ok", "Client created.");
}

export async function toggleClient(fd: FormData) {
  let user;
  try {
    user = await writeUser("clients", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/clients", "error", (e as Error).message);
  }
  const id = Number(fd.get("id"));
  const c = await prisma.client.findUnique({ where: { id } });
  if (!c) back("/clients", "error", "Client not found.");
  await prisma.client.update({ where: { id }, data: { isActive: !c!.isActive } });
  await prisma.auditLog.create({
    data: { username: user.username, module: "clients", action: c!.isActive ? "SUSPEND" : "RESTORE", entityType: "Client", entityId: id, detail: "{}" },
  });
  revalidatePath("/clients");
  back("/clients", "ok", c!.isActive ? `${c!.name} suspended.` : `${c!.name} restored.`);
}

export async function saveClientCategory(fd: FormData) {
  let user;
  try {
    user = await writeUser("clients", fd);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/clients/categories", "error", (e as Error).message);
  }
  const name = str(fd, "name");
  if (!name) back("/clients/categories", "error", "Category name is required.");
  const exists = await prisma.clientCategory.findFirst({ where: { name } });
  if (exists) back("/clients/categories", "error", "That category already exists.");
  await prisma.clientCategory.create({ data: { name } });
  await prisma.auditLog.create({
    data: { username: user.username, module: "clients", action: "CREATE", entityType: "ClientCategory", detail: JSON.stringify({ name }) },
  });
  revalidatePath("/clients/categories");
  back("/clients/categories", "ok", "Category added.");
}
