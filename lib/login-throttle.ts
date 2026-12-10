import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { prisma } from "./db";

const WINDOW_MS = 15 * 60_000;
const MAX_ATTEMPTS = 5;

function keyFor(username: string, ip: string) {
  return createHash("sha256").update(`${username.toLowerCase()}\n${ip}`).digest("hex");
}

export async function loginKey(username: string) {
  const h = headers();
  const ip = h.get("cf-connecting-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return keyFor(username, ip);
}

export async function assertLoginAllowed(key: string) {
  const row = await prisma.loginAttempt.findUnique({ where: { key } });
  if (!row) return;
  if (row.lockedUntil && row.lockedUntil.getTime() > Date.now()) {
    throw new Error("Too many sign-in attempts. Try again in 15 minutes.");
  }
  if (Date.now() - row.windowStart.getTime() > WINDOW_MS) {
    await prisma.loginAttempt.update({ where: { key }, data: { count: 0, windowStart: new Date(), lockedUntil: null } });
  } else if (row.count >= MAX_ATTEMPTS) {
    const lockedUntil = new Date(Date.now() + WINDOW_MS);
    await prisma.loginAttempt.update({ where: { key }, data: { lockedUntil } });
    throw new Error("Too many sign-in attempts. Try again in 15 minutes.");
  }
}

export async function recordLoginFailure(key: string) {
  const row = await prisma.loginAttempt.findUnique({ where: { key } });
  if (!row || Date.now() - row.windowStart.getTime() > WINDOW_MS) {
    await prisma.loginAttempt.upsert({
      where: { key },
      create: { key, count: 1, windowStart: new Date() },
      update: { count: 1, windowStart: new Date(), lockedUntil: null },
    });
    return;
  }
  const count = row.count + 1;
  await prisma.loginAttempt.update({
    where: { key },
    data: { count, lockedUntil: count >= MAX_ATTEMPTS ? new Date(Date.now() + WINDOW_MS) : null },
  });
}

export async function clearLoginFailures(key: string) {
  await prisma.loginAttempt.deleteMany({ where: { key } });
}
