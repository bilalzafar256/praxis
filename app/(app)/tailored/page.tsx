import { redirect } from "next/navigation";

import { TailoredSetup } from "@/components/session/tailored-setup";
import { getSession } from "@/lib/auth/session";

export default async function TailoredPage() {
  const auth = await getSession();
  if (!auth.userId) redirect("/login");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Tailored session</h1>
        <p className="mt-1 text-[var(--muted-foreground)]">
          Upload your CV and the job description for an interview tuned to both.
        </p>
      </div>
      <TailoredSetup />
    </div>
  );
}
