import { cookies } from "next/headers";
import { randomBytes, createHmac, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./db";

export const SESSION_COOKIE = "ams_sid";
export const CSRF_COOKIE = "ams_csrf";

const SECRET = process.env.SESSION_SECRET || "dev-only-change-me-ams-v6";

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(plain, hash);
  } catch {
    return false;
  }
}

export function newSid(): string {
  return randomBytes(24).toString("hex");
}

export function signCsrf(sid: string): string {
  return createHmac("sha256", SECRET).update(sid).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const A = Buffer.from(a || "");
  const B = Buffer.from(b || "");
  if (A.length !== B.length) return false;
  return timingSafeEqual(A, B);
}

export type CurrentUser = {
  id: number;
  username: string;
  fullName: string;
  role: string;
  isReadOnly: boolean;
  permsJson: string;
  sid: string;
};

/** Resolve the signed-in user from the session cookie, or null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const jar = cookies();
  const sid = jar.get(SESSION_COOKIE)?.value;
  if (!sid) return null;

  const session = await prisma.session.findUnique({
    where: { sid },
    include: { user: true },
  });
  if (!session || session.endedAt) return null;

  const hours = 12;
  const ageMs = Date.now() - session.createdAt.getTime();
  if (ageMs > hours * 3600_000) return null;

  if (!session.user.isActive) return null;

  // heartbeat, but not on every single request
  if (Date.now() - session.lastSeenAt.getTime() > 60_000) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => {});
  }

  return {
    id: session.user.id,
    username: session.user.username,
    fullName: session.user.fullName,
    role: session.user.role,
    isReadOnly: session.user.isReadOnly,
    permsJson: session.user.perms,
    sid,
  };
}

export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new Error("UNAUTHENTICATED");
  return u;
}
