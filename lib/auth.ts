import { cookies } from "next/headers";
import { randomBytes, createHmac, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./db";

export const SESSION_COOKIE = "ams_sid";
export const CSRF_COOKIE = "ams_csrf";

const developmentSecret = randomBytes(32).toString("hex");

function sessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured before authentication can be used in production.");
  }
  return developmentSecret;
}

export function sessionTtlSeconds(configuredHours?: number): number {
  const hours = Number(configuredHours ?? process.env.SESSION_TTL_HOURS ?? 12);
  const safeHours = Number.isFinite(hours) ? Math.min(168, Math.max(1, hours)) : 12;
  return Math.trunc(safeHours * 3600);
}

export function authCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "1" || (process.env.COOKIE_SECURE !== "0" && process.env.NODE_ENV === "production"),
    path: "/",
    maxAge,
  };
}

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
  return createHmac("sha256", sessionSecret()).update(sid).digest("hex");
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

  const ageMs = Date.now() - session.createdAt.getTime();
  if (session.expiresAt && session.expiresAt.getTime() <= Date.now()) return null;
  if (!session.expiresAt && ageMs > sessionTtlSeconds() * 1000) return null;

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
