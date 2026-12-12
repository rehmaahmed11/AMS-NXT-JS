"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { adminUser, writeUser } from "@/lib/guard";
import { hashPassword } from "@/lib/auth";
import { parseDate, str, int, bool, isNextRedirect } from "@/lib/helpers";
import { toPaisa } from "@/lib/money";
import { MODULES } from "@/lib/perms";

function back(p: string, k: "ok" | "error", m: string): never {
  redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);
}

export async function saveUser(fd: FormData) {
  let user;
  try { user = await adminUser(undefined, fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/admin/users", "error", (e as Error).message); }

  const id = int(fd, "id");
  const username = str(fd, "username").toLowerCase();
  const fullName = str(fd, "fullName");
  const password = str(fd, "password");
  const role = str(fd, "role", "USER");

  if (!fullName) back("/admin/users", "error", "Full name is required.");
  if (!id && !/^[a-z0-9._-]{3,32}$/.test(username))
    back("/admin/users", "error", "Username must be 3–32 characters: letters, digits, dot, dash, underscore.");
  if (!id && password.length < 6) back("/admin/users", "error", "Password must be at least 6 characters.");
  if (role === "ROOT" && user.role !== "ROOT") back("/admin/users", "error", "Only a root user can create another root.");

  // build the permission map from the checkbox pairs
  const perms: Record<string, string> = {};
  for (const m of MODULES) {
    const v = String(fd.get(`perm_${m.key}`) || "none");
    if (v !== "none") perms[m.key] = v;
  }

  if (id) {
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) back("/admin/users", "error", "User not found.");
    if (existing!.role === "ROOT" && user.role !== "ROOT") back("/admin/users", "error", "You cannot edit a root user.");

    await prisma.user.update({
      where: { id },
      data: {
        fullName,
        role,
        perms: JSON.stringify(perms),
        isActive: fd.get("isActive") === null ? true : bool(fd, "isActive"),
        isReadOnly: bool(fd, "isReadOnly"),
        ...(password ? { passwordHash: hashPassword(password) } : {}),
      },
    });
    await prisma.auditLog.create({
      data: { username: user.username, module: "admin", action: "USER_UPDATE", entityType: "User", entityId: id, detail: JSON.stringify({ role, perms }) },
    });
    revalidatePath("/admin/users");
    back("/admin/users", "ok", "User updated.");
  }

  const dup = await prisma.user.findUnique({ where: { username } });
  if (dup) back("/admin/users", "error", "That username is taken.");

  const created = await prisma.user.create({
    data: { username, fullName, role, passwordHash: hashPassword(password), perms: JSON.stringify(perms) },
  });
  await prisma.auditLog.create({
    data: { username: user.username, module: "admin", action: "USER_CREATE", entityType: "User", entityId: created.id, detail: JSON.stringify({ username, role }) },
  });
  revalidatePath("/admin/users");
  back("/admin/users", "ok", "User created.");
}

export async function toggleUser(fd: FormData) {
  let user;
  try { user = await adminUser(undefined, fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/admin/users", "error", (e as Error).message); }
  const id = int(fd, "id");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) back("/admin/users", "error", "User not found.");
  if (u!.role === "ROOT" && user.role !== "ROOT") back("/admin/users", "error", "You cannot suspend a root user.");
  if (u!.id === user.id) back("/admin/users", "error", "You cannot suspend yourself.");

  await prisma.user.update({ where: { id }, data: { isActive: !u!.isActive } });
  await prisma.auditLog.create({
    data: { username: user.username, module: "admin", action: u!.isActive ? "USER_SUSPEND" : "USER_RESTORE", entityType: "User", entityId: id, detail: "{}" },
  });
  revalidatePath("/admin/users");
  back("/admin/users", "ok", u!.isActive ? "User suspended." : "User restored.");
}

export async function toggleReadOnly(fd: FormData) {
  let user;
  try { user = await adminUser(undefined, fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/admin/users", "error", (e as Error).message); }
  const id = int(fd, "id");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) back("/admin/users", "error", "User not found.");
  await prisma.user.update({ where: { id }, data: { isReadOnly: !u!.isReadOnly } });
  await prisma.auditLog.create({
    data: { username: user.username, module: "admin", action: "USER_READONLY", entityType: "User", entityId: id, detail: JSON.stringify({ readOnly: !u!.isReadOnly }) },
  });
  revalidatePath("/admin/users");
  back("/admin/users", "ok", u!.isReadOnly ? "Read-only mode off." : "Read-only mode on.");
}

export async function saveSettings(fd: FormData) {
  let user;
  try { user = await adminUser(undefined, fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/admin/settings", "error", (e as Error).message); }

  await prisma.settings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      companyName: str(fd, "companyName", "Fazal Building Materials"),
      tagline: str(fd, "tagline"),
      address: str(fd, "address"),
      phone: str(fd, "phone"),
      phone2: str(fd, "phone2"),
      ntn: str(fd, "ntn"),
      billTermsText: str(fd, "billTermsText"),
      qrPublicBase: str(fd, "qrPublicBase"),
      allowNegativeStock: bool(fd, "allowNegativeStock"),
      showUrduBill: bool(fd, "showUrduBill"),
    },
    update: {
      companyName: str(fd, "companyName", "Fazal Building Materials"),
      tagline: str(fd, "tagline"),
      address: str(fd, "address"),
      phone: str(fd, "phone"),
      phone2: str(fd, "phone2"),
      ntn: str(fd, "ntn"),
      billTermsText: str(fd, "billTermsText"),
      qrPublicBase: str(fd, "qrPublicBase"),
      allowNegativeStock: bool(fd, "allowNegativeStock"),
      showUrduBill: bool(fd, "showUrduBill"),
    },
  });
  await prisma.auditLog.create({
    data: { username: user.username, module: "admin", action: "SETTINGS_UPDATE", entityType: "Settings", entityId: 1, detail: "{}" },
  });
  revalidatePath("/admin/settings");
  back("/admin/settings", "ok", "Settings saved.");
}

export async function saveMasters(fd: FormData) {
  let user;
  try { user = await writeUser("admin", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/admin/masters", "error", (e as Error).message); }

  const kind = str(fd, "kind");
  const name = str(fd, "name");
  if (!name) back("/admin/masters", "error", "Name is required.");

  try {
    if (kind === "account_category") await prisma.accountCategory.create({ data: { name } });
    else if (kind === "client_category") await prisma.clientCategory.create({ data: { name } });
    else if (kind === "material_category") await prisma.materialCategory.create({ data: { name } });
    else if (kind === "cashflow_category") await prisma.cashFlowCategory.create({ data: { name, direction: str(fd, "direction", "OUT") } });
    else if (kind === "cashflow_subcategory") {
      const categoryId = int(fd, "categoryId");
      if (!categoryId) back("/admin/masters", "error", "Pick the parent category.");
      await prisma.cashFlowSubcategory.create({ data: { name, categoryId } });
    } else if (kind === "cashflow_party") await prisma.cashFlowParty.create({ data: { name } });
    else if (kind === "terms") await prisma.termsAndConditions.create({ data: { title: name, body: str(fd, "body") } });
    else if (kind === "loan_party") await prisma.loanParty.create({ data: { name, phone: str(fd, "phone") } });
    else if (kind === "staff_email") await prisma.staffEmail.create({ data: { email: name, label: str(fd, "label") } });
    else back("/admin/masters", "error", "Unknown list type.");
    await prisma.auditLog.create({
      data: { username: user.username, module: "admin", action: "MASTER_CREATE", entityType: kind, detail: JSON.stringify({ name }) },
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/admin/masters", "error", "Could not add the entry (it may already exist). " + (e as Error).message.slice(0, 80));
  }
  revalidatePath("/admin/masters");
  back("/admin/masters", "ok", "Entry added.");
}

/** Take a full database snapshot (copy of the SQLite file) on the server. */
export async function takeSnapshot(fd: FormData) {
  let user;
  try { user = await adminUser(undefined, fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/admin/governance", "error", (e as Error).message); }

  const label = str(fd, "label") || "manual";
  const backupSettings = await prisma.dailyDbBackupSettings.findUnique({ where: { id: 1 } });
  const { createBackup } = await import("@/lib/backup");
  try {
    const info = await createBackup(label, backupSettings?.targetDir);
    await prisma.dailyDbBackupHistory.create({
      data: {
        fileName: info.fileName,
        sizeBytes: info.sizeBytes,
        status: "OK",
        triggerType: "MANUAL",
        finishedAt: new Date(),
        message: `${label}; sha256=${info.checksumSha256}`,
      },
    });
    await prisma.auditLog.create({
      data: { username: user.username, module: "admin", action: "BACKUP", entityType: "Database", detail: JSON.stringify(info) },
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    await prisma.dailyDbBackupHistory.create({
      data: { status: "FAILED", triggerType: "MANUAL", finishedAt: new Date(), message: (e as Error).message.slice(0, 200) },
    });
    back("/admin/governance", "error", "Backup failed: " + (e as Error).message);
  }
  revalidatePath("/admin/governance");
  back("/admin/governance", "ok", "Snapshot saved to the backups folder.");
}

/** Wipe test data while keeping logins and settings. Always snapshots first. */
export async function wipeOperationalData(fd: FormData) {
  let user;
  try { user = await adminUser(undefined, fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/admin/governance", "error", (e as Error).message); }
  if (user.role !== "ROOT") back("/admin/governance", "error", "Only a root user can wipe data.");

  const confirm = str(fd, "confirm");
  if (confirm !== "WIPE") back("/admin/governance", "error", 'Type WIPE in the box to confirm.');

  const { createBackup } = await import("@/lib/backup");
  let info;
  try {
    info = await createBackup("pre-wipe");
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/admin/governance", "error", "Wipe blocked because a verified backup could not be created: " + (e as Error).message);
  }

  await prisma.$transaction(async (tx) => {
    const { reverseDailyDifference } = await import("@/lib/reconciliation");
    const dailyDifferences = await tx.cashDayDifference.findMany({ where: { status: "POSTED" } });
    for (const difference of dailyDifferences) await reverseDailyDifference(tx, difference.id);
    const reconciliations = await tx.accountReconciliation.findMany({ where: { differencePaisa: { not: 0 } } });
    for (const reconciliation of reconciliations) {
      await tx.accountTransaction.updateMany({
        where: { sourceType: "RECONCILIATION", sourceId: reconciliation.id, isVoid: false },
        data: { isVoid: true, voidedAt: new Date() },
      });
    }
    await tx.stockRestoreAllocation.deleteMany();
    await tx.stockIssueAllocation.deleteMany();
    await tx.supplierPaymentAllocation.deleteMany();
    await tx.driverPaymentAllocation.deleteMany();
    await tx.driverWaiveAllocation.deleteMany();
    await tx.driverWaiveOff.deleteMany();
    await tx.requestReplay.deleteMany();
    await tx.bookingAdvanceAllocation.deleteMany();
    await tx.accountTransfer.deleteMany();
    await tx.directSaleDraft.deleteMany();
    await tx.directSaleItem.deleteMany();
    await tx.directSale.deleteMany();
    await tx.grnAllocation.deleteMany();
    await tx.grnItem.deleteMany();
    await tx.grnCharge.deleteMany();
    await tx.grn.deleteMany();
    await tx.bookingAllocation.deleteMany();
    await tx.bookingItem.deleteMany();
    await tx.booking.deleteMany();
    await tx.materialReturnItem.deleteMany();
    await tx.materialReturn.deleteMany();
    await tx.accountTransaction.deleteMany();
    await tx.cashDayDifference.deleteMany();
    await tx.cashDayAccountPosition.deleteMany();
    await tx.cashDayLock.deleteMany();
    await tx.accountReconciliation.deleteMany();
    await tx.cashFlowEntryAudit.deleteMany();
    await tx.cashFlowEntry.deleteMany();
    await tx.supplierPayment.deleteMany();
    await tx.deliveryPersonPayment.deleteMany();
    await tx.deliveryRent.deleteMany();
    await tx.stockMovement.deleteMany();
    await tx.stockAdjustment.deleteMany();
    await tx.pendingBill.deleteMany();
    await tx.cementConversion.deleteMany();
    await tx.cementConversionLayer.deleteMany();
    await tx.billCounter.deleteMany();
    await tx.tenantWipeBackupHistory.create({
      data: { fileName: info.fileName, status: "OK", wipedBy: user.username },
    });
    await tx.auditLog.create({
      data: { username: user.username, module: "admin", action: "WIPE", entityType: "Database", detail: JSON.stringify(info) },
    });
  });

  revalidatePath("/admin/governance");
  back("/admin/governance", "ok", `Operational data wiped. Snapshot kept as ${info.fileName}.`);
}
