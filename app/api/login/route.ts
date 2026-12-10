import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword, newSid, SESSION_COOKIE, CSRF_COOKIE, signCsrf, sessionTtlSeconds, authCookieOptions } from "@/lib/auth";
import { assertLoginAllowed, clearLoginFailures, loginKey, recordLoginFailure } from "@/lib/login-throttle";

export async function POST(req: Request) {
  const form = await req.formData();
  const username = String(form.get("username") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  const fail = (msg: string) =>
    NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(msg)}`, req.url), 303);

  if (!username || !password) return fail("Enter your username and password.");

  const throttleKey = await loginKey(username);
  try {
    await assertLoginAllowed(throttleKey);
  } catch (e) {
    return fail((e as Error).message);
  }
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await recordLoginFailure(throttleKey);
    return fail("Wrong username or password.");
  }
  if (!user.isActive) {
    await recordLoginFailure(throttleKey);
    return fail("This account is suspended. Contact the administrator.");
  }

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const ttl = sessionTtlSeconds(settings?.sessionHours);
  const sid = newSid();
  await prisma.session.create({ data: { sid, userId: user.id, lastSeenAt: new Date(), expiresAt: new Date(Date.now() + ttl * 1000) } });
  await clearLoginFailures(throttleKey);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.activitySession.create({
    data: { activitySid: sid, username: user.username, userId: user.id },
  });
  await prisma.auditLog.create({
    data: { username: user.username, module: "auth", action: "LOGIN", detail: "{}" },
  });

  const res = NextResponse.redirect(new URL("/", req.url), 303);
  res.cookies.set(SESSION_COOKIE, sid, authCookieOptions(ttl));
  res.cookies.set(CSRF_COOKIE, signCsrf(sid), { ...authCookieOptions(ttl), httpOnly: false });
  return res;
}
