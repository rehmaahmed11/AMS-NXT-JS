"use server";

import { redirect } from "next/navigation";
import { isNextRedirect } from "@/lib/helpers";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword, newSid, SESSION_COOKIE, CSRF_COOKIE, signCsrf, sessionTtlSeconds, authCookieOptions } from "@/lib/auth";
import { assertLoginAllowed, clearLoginFailures, loginKey, recordLoginFailure } from "@/lib/login-throttle";

export async function loginAction(fd: FormData) {
  const username = String(fd.get("username") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");

  if (!username || !password) {
    redirect("/login?error=" + encodeURIComponent("Enter your username and password."));
  }

  const throttleKey = await loginKey(username);
  try {
    await assertLoginAllowed(throttleKey);
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    redirect("/login?error=" + encodeURIComponent((e as Error).message));
  }
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await recordLoginFailure(throttleKey);
    redirect("/login?error=" + encodeURIComponent("Wrong username or password."));
  }
  if (!user.isActive) {
    await recordLoginFailure(throttleKey);
    redirect("/login?error=" + encodeURIComponent("This account is suspended. Contact the administrator."));
  }

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const ttl = sessionTtlSeconds(settings?.sessionHours);
  const sid = newSid();
  await prisma.session.create({
    data: { sid, userId: user.id, lastSeenAt: new Date(), expiresAt: new Date(Date.now() + ttl * 1000) },
  });
  await clearLoginFailures(throttleKey);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.activitySession.create({
    data: { activitySid: sid, username: user.username, userId: user.id, startedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: { username: user.username, module: "auth", action: "LOGIN", detail: "{}" },
  });

  const jar = cookies();
  jar.set(SESSION_COOKIE, sid, authCookieOptions(ttl));
  jar.set(CSRF_COOKIE, signCsrf(sid), { ...authCookieOptions(ttl), httpOnly: false });

  redirect("/");
}

export async function bootstrapAdmin(fd: FormData) {
  const count = await prisma.user.count();
  if (count > 0) redirect("/login?error=" + encodeURIComponent("Setup is already complete."));

  const username = String(fd.get("username") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const fullName = String(fd.get("fullName") || "").trim();

  if (!/^[a-z0-9._-]{3,32}$/.test(username))
    redirect("/setup?error=" + encodeURIComponent("Username: 3–32 characters, letters/digits/._- only."));
  if (password.length < 6)
    redirect("/setup?error=" + encodeURIComponent("Password must be at least 6 characters."));

  await prisma.user.create({
    data: {
      username,
      passwordHash: hashPassword(password),
      fullName: fullName || "Administrator",
      role: "ROOT",
      perms: "{}",
    },
  });
  redirect("/login?ok=" + encodeURIComponent("Account created. Sign in to continue."));
}
