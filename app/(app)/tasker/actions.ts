"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { writeUser } from "@/lib/guard";
import { parseDate, str, int, isNextRedirect } from "@/lib/helpers";
import { toMicro } from "@/lib/units";
import { nextDocNo } from "@/lib/seq";

function back(p: string, k: "ok" | "error", m: string): never {
  redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);
}

/**
 * Tasker state machine: NEW → NOTED → LOADED → DISPATCHED → DELIVERED.
 * Only admins may create, cancel or delete a task. Advancing is open to tasker users.
 * Moving a task never posts a sale, a payment or a stock movement.
 */
const FLOW: Record<string, string[]> = {
  NEW: ["NOTED"],
  NOTED: ["LOADED"],
  LOADED: ["DISPATCHED"],
  DISPATCHED: ["DELIVERED"],
  DELIVERED: [],
};

export async function createTask(fd: FormData) {
  let user;
  try { user = await writeUser("tasker", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/tasker", "error", (e as Error).message); }
  if (user.role !== "ADMIN" && user.role !== "ROOT")
    back("/tasker", "error", "Only administrators can create tasks.");

  const title = str(fd, "title");
  if (!title) back("/tasker", "error", "Give the task a title.");

  const materialId = int(fd, "materialId");
  const qtyMicro = toMicro(str(fd, "qty"));

  try {
    await prisma.$transaction(async (tx) => {
      const taskNo = await nextDocNo(tx, "TASK", new Date());
      const t = await tx.taskerTask.create({
        data: {
          taskNo,
          title,
          description: str(fd, "description"),
          clientId: int(fd, "clientId") || null,
          supplierId: int(fd, "supplierId") || null,
          assignee: str(fd, "assignee"),
          status: "NEW",
          priority: str(fd, "priority", "NORMAL"),
          dueAt: str(fd, "dueAt") ? parseDate(fd.get("dueAt")) : null,
          noteDeadlineAt: str(fd, "noteDeadlineAt") ? parseDate(fd.get("noteDeadlineAt")) : null,
          deliveryDeadlineAt: str(fd, "deliveryDeadlineAt") ? parseDate(fd.get("deliveryDeadlineAt")) : null,
          vehicleNo: str(fd, "vehicleNo"),
          notes: str(fd, "notes"),
          createdBy: user.username,
        },
      });
      if (materialId && qtyMicro) {
        await tx.taskerItem.create({
          data: { taskId: t.id, materialId, qtyMicro, unit: str(fd, "unit", "BAGS") },
        });
      }
      await tx.taskerEvent.create({
        data: { taskId: t.id, action: "CREATE", toStatus: "NEW", username: user.username, note: "Task created" },
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "tasker", action: "CREATE", entityType: "TaskerTask", entityId: t.id, detail: JSON.stringify({ taskNo, title }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/tasker", "error", (e as Error).message);
  }
  revalidatePath("/tasker");
  back("/tasker", "ok", "Task created.");
}

export async function advanceTask(fd: FormData) {
  let user;
  try { user = await writeUser("tasker", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/tasker", "error", (e as Error).message); }

  const id = int(fd, "id");
  const to = str(fd, "to");
  const t = await prisma.taskerTask.findUnique({ where: { id } });
  if (!t) back("/tasker", "error", "Task not found.");
  if (t!.cancelledAt) back("/tasker", "error", "That task is cancelled.");

  const allowed = FLOW[t!.status] ?? [];
  if (!allowed.includes(to))
    back("/tasker", "error", `A task in ${t!.status} cannot move to ${to}. Follow the board order.`);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.taskerTask.update({ where: { id }, data: { status: to } });
      await tx.taskerEvent.create({
        data: {
          taskId: id, action: to, fromStatus: t!.status, toStatus: to,
          username: user.username, note: str(fd, "note"),
        },
      });
      await tx.auditLog.create({
        data: { username: user.username, module: "tasker", action: to, entityType: "TaskerTask", entityId: id, detail: JSON.stringify({ from: t!.status, to }) },
      });
    });
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    back("/tasker", "error", (e as Error).message);
  }
  revalidatePath("/tasker");
  back("/tasker", "ok", `Task moved to ${to}. No sale or payment was posted.`);
}

export async function cancelTask(fd: FormData) {
  let user;
  try { user = await writeUser("tasker", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/tasker", "error", (e as Error).message); }
  if (user.role !== "ADMIN" && user.role !== "ROOT")
    back("/tasker", "error", "Only administrators can cancel tasks.");

  const id = int(fd, "id");
  const t = await prisma.taskerTask.findUnique({ where: { id } });
  if (!t) back("/tasker", "error", "Task not found.");
  if (t!.cancelledAt) back("/tasker", "error", "Already cancelled.");

  await prisma.$transaction(async (tx) => {
    await tx.taskerTask.update({ where: { id }, data: { cancelledAt: new Date() } });
    await tx.taskerEvent.create({
      data: { taskId: id, action: "CANCEL", fromStatus: t!.status, username: user.username, note: str(fd, "note") },
    });
    await tx.auditLog.create({
      data: { username: user.username, module: "tasker", action: "CANCEL", entityType: "TaskerTask", entityId: id, detail: "{}" },
    });
  });
  revalidatePath("/tasker");
  back("/tasker", "ok", "Task cancelled.");
}

export async function deleteTask(fd: FormData) {
  let user;
  try { user = await writeUser("tasker", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/tasker", "error", (e as Error).message); }
  if (user.role !== "ADMIN" && user.role !== "ROOT")
    back("/tasker", "error", "Only administrators can delete tasks.");

  const id = int(fd, "id");
  const t = await prisma.taskerTask.findUnique({ where: { id } });
  if (!t) back("/tasker", "error", "Task not found.");

  await prisma.$transaction(async (tx) => {
    await tx.taskerCleanupLog.create({
      data: { taskId: id, taskNo: t!.taskNo, deletedBy: user.username },
    });
    await tx.taskerEvent.deleteMany({ where: { taskId: id } });
    await tx.taskerItem.deleteMany({ where: { taskId: id } });
    await tx.taskerTask.delete({ where: { id } });
    await tx.auditLog.create({
      data: { username: user.username, module: "tasker", action: "DELETE", entityType: "TaskerTask", entityId: id, detail: JSON.stringify({ taskNo: t!.taskNo }) },
    });
  });
  revalidatePath("/tasker");
  back("/tasker", "ok", "Task deleted (logged in the cleanup trail).");
}

export async function resetDeadline(fd: FormData) {
  let user;
  try { user = await writeUser("tasker", fd); }
  catch (e) { if (isNextRedirect(e)) throw e; back("/tasker", "error", (e as Error).message); }
  const id = int(fd, "id");
  const t = await prisma.taskerTask.findUnique({ where: { id } });
  if (!t) back("/tasker", "error", "Task not found.");
  const newDeadline = parseDate(fd.get("deliveryDeadlineAt"));

  await prisma.$transaction(async (tx) => {
    await tx.taskerDeadlineReset.create({
      data: { taskId: id, oldDeadline: t!.deliveryDeadlineAt, newDeadline, reason: str(fd, "reason"), username: user.username },
    });
    await tx.taskerTask.update({ where: { id }, data: { deliveryDeadlineAt: newDeadline } });
    await tx.taskerEvent.create({
      data: { taskId: id, action: "DEADLINE_RESET", username: user.username, note: str(fd, "reason") },
    });
  });
  revalidatePath("/tasker");
  back("/tasker", "ok", "Deadline reset and logged.");
}
