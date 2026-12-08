import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";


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
    <div className="flex min-h-screen items-center justify-center bg-[#f6f5f2] p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#bf4726] text-lg font-black text-white">
            FB
          </div>
          <h1 className="text-xl font-bold tracking-tight">Fazal Building Materials</h1>
          <p className="mt-1 text-sm text-[#6f6a62]">Sign in to your workspace</p>
        </div>

        <div className="card card-pad">
          {searchParams.error ? (
            <div className="error-box mb-4">{searchParams.error}</div>
          ) : null}
          {searchParams.ok ? <div className="ok-box mb-4">{searchParams.ok}</div> : null}

          <form action="/api/login" method="post" className="space-y-3">
            <div>
              <label className="label">Username</label>
              <input name="username" className="input" autoComplete="username" autoFocus required />
            </div>
            <div>
              <label className="label">Password</label>
              <input
                name="password"
                type="password"
                className="input"
                autoComplete="current-password"
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full">
              Sign in
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-[11px] text-[#a8a29a]">
          Single-store deployment · all data stays on this machine
        </p>
      </div>
    </div>
  );
}
