import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser, signCsrf, safeEqual, CSRF_COOKIE, CurrentUser } from "./auth";
import { levelFor, canEdit, canView, parsePerms, PermLevel } from "./perms";

export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** For pages: redirect to login when signed out. */
export async function pageUser(module?: string): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (module) {
    const lvl = levelFor(u.role, parsePerms(u.permsJson), u.isReadOnly, module);
    if (!canView(lvl)) redirect("/no-access");
  }
  return u;
}

/** For server actions: throw if the user may not WRITE this module. */
export async function writeUser(module: string, fd?: FormData): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AppError("Your session expired. Sign in again.", 401);
  const lvl = levelFor(u.role, parsePerms(u.permsJson), u.isReadOnly, module);
  if (!canEdit(lvl)) throw new AppError("You do not have write access to this module.", 403);
  await assertCsrf(fd, u.sid);
  return u;
}

export async function readUser(module: string): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AppError("Your session expired. Sign in again.", 401);
  const lvl = levelFor(u.role, parsePerms(u.permsJson), u.isReadOnly, module);
  if (!canView(lvl)) throw new AppError("You do not have access to this module.", 403);
  return u;
}

export async function adminUser(module?: string, fd?: FormData): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AppError("Your session expired. Sign in again.", 401);
  if (u.role !== "ADMIN" && u.role !== "ROOT")
    throw new AppError("Administrators only.", 403);
  if (module) {
    const lvl = levelFor(u.role, parsePerms(u.permsJson), u.isReadOnly, module);
    if (!canEdit(lvl)) throw new AppError("Read-only mode is on.", 403);
  }
  await assertCsrf(fd, u.sid);
  return u;
}

/** Double-submit CSRF: the submitted field must match the session-bound cookie. */
export async function assertCsrf(fd?: FormData, sid?: string) {
  const jar = cookies();
  const cookieVal = jar.get(CSRF_COOKIE)?.value || "";
  const formVal = String(fd?.get("_csrf") || "");
  if (!cookieVal) throw new AppError("Missing security token. Reload the page.", 403);
  if (!formVal) throw new AppError("Missing security token. Reload the page.", 403);
  if (!safeEqual(cookieVal, formVal))
    throw new AppError("Security token mismatch. Reload the page.", 403);
  if (sid && !safeEqual(cookieVal, signCsrf(sid)))
    throw new AppError("Security token is not valid for this session. Sign in again.", 403);
}

export function csrfToken(sid: string) {
  return signCsrf(sid);
}

export function permLevel(u: CurrentUser, module: string): PermLevel {
  return levelFor(u.role, parsePerms(u.permsJson), u.isReadOnly, module);
}

export function requirePerm(u: CurrentUser, module: string): PermLevel {
  const lvl = permLevel(u, module);
  if (!canView(lvl)) throw new AppError("You do not have access to this module.", 403);
  return lvl;
}
