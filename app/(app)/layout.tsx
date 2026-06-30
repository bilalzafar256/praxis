import { redirect } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { getSession } from "@/lib/auth/session";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  // Defence in depth — middleware already gates this, but never render the
  // shell without a verified session.
  if (!session.userId) {
    redirect("/login");
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader username={session.username} role={session.role} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {children}
      </main>
    </div>
  );
}
