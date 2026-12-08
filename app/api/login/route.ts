import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword, newSid, SESSION_COOKIE, CSRF_COOKIE, signCsrf } from "@/lib/auth";

export async function POST(req: Request) {
  const form = await req.formData();
  const username = String(form.get("username") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  const fail = (msg: string) =>
    NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(msg)}`, req.url), 303);

  if (!username || !password) return fail("Enter your username and password.");

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !verifyPassword(password, user.passwordHash))
    return fail("Wrong username or password.");
  if (!user.isActive) return fail("This account is suspended. Contact the administrator.");

  const sid = newSid();
  await prisma.session.create({ data: { sid, userId: user.id, lastSeenAt: new Date() } });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.activitySession.create({
    data: { activitySid: sid, username: user.username, userId: user.id },
  });
  await prisma.auditLog.create({
    data: { username: user.username, module: "auth", action: "LOGIN", detail: "{}" },
  });

  const res = NextResponse.redirect(new URL("/", req.url), 303);
  res.cookies.set(SESSION_COOKIE, sid, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12,
  });
  res.cookies.set(CSRF_COOKIE, signCsrf(sid), {
    httpOnly: false, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12,
  });
  return res;
}
