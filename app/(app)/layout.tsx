import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import Shell from "@/components/Shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await getCurrentUser();
  if (!u) redirect("/login");

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });

  return (
    <Shell
      user={{
        username: u.username,
        fullName: u.fullName,
        role: u.role,
        isReadOnly: u.isReadOnly,
      }}
      company={settings?.companyName || "Fazal Building Materials"}
    >
      {children}
    </Shell>
  );
}
