import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, CSRF_COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  const jar = cookies();
  const sid = jar.get(SESSION_COOKIE)?.value;
  if (sid) {
    const s = await prisma.session.findUnique({ where: { sid } });
    if (s) {
      await prisma.session.update({ where: { id: s.id }, data: { endedAt: new Date() } });
      await prisma.activitySession
        .updateMany({ where: { activitySid: sid }, data: { endedAt: new Date() } })
        .catch(() => {});
      await prisma.auditLog.create({
        data: { username: s.userId ? String(s.userId) : "", module: "auth", action: "LOGOUT", detail: "{}" },
      });
    }
  }
  jar.delete(SESSION_COOKIE);
  jar.delete(CSRF_COOKIE);
  return NextResponse.redirect(new URL("/login", req.url), 303);
}
