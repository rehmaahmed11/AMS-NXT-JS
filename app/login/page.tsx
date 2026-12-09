import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { AuthShell, PasswordInput } from "@/components/AuthShell";
import { AlertCircle, CheckCircle2, LogIn } from "lucide-react";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string; ok?: string };
}) {
  const u = await getCurrentUser();
  if (u) redirect("/");
  const userCount = await prisma.user.count();
  if (userCount === 0) redirect("/setup");

  return (
    <AuthShell mode="login">
      {searchParams.error ? (
        <div className="error-box mb-5"><AlertCircle size={16} className="mt-0.5 shrink-0" />{searchParams.error}</div>
      ) : null}
      {searchParams.ok ? (
        <div className="ok-box mb-5"><CheckCircle2 size={16} className="mt-0.5 shrink-0" />{searchParams.ok}</div>
      ) : null}
      <form action="/api/login" method="post" className="space-y-4">
        <div>
          <label htmlFor="username" className="label">Username</label>
          <input id="username" name="username" className="input" autoComplete="username" autoFocus required placeholder="Enter your username" />
        </div>
        <div>
          <div className="flex items-center justify-between"><label htmlFor="password" className="label">Password</label></div>
          <PasswordInput />
        </div>
        <button type="submit" className="btn-primary mt-2 w-full">Sign in to workspace <LogIn size={16} /></button>
      </form>
    </AuthShell>
  );
}
