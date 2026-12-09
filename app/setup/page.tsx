import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { bootstrapAdmin } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const count = await prisma.user.count();
  if (count > 0) redirect("/login");

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f5f2] p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#bf4726] text-lg font-black text-white">
            FB
          </div>
          <h1 className="text-xl font-bold tracking-tight">First-run setup</h1>
          <p className="mt-1 text-sm text-[#6f6a62]">
            Create the root administrator account. This appears only once.
          </p>
        </div>

        <div className="card card-pad">
          {searchParams.error ? <div className="error-box mb-4">{searchParams.error}</div> : null}
          <form action={bootstrapAdmin} className="space-y-3">
            <div>
              <label className="label">Full name</label>
              <input name="fullName" className="input" placeholder="Owner name" required />
            </div>
            <div>
              <label className="label">Username</label>
              <input name="username" className="input" placeholder="admin" required />
            </div>
            <div>
              <label className="label">Password</label>
              <input name="password" type="password" className="input" minLength={6} required />
            </div>
            <button type="submit" className="btn-primary w-full">
              Create account
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
