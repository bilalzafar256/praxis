import { Sparkles } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { logger } from "@/lib/observability/logger";
import { withServerContext } from "@/lib/observability/server";

export default async function DashboardPage() {
  const session = await getSession();

  await withServerContext(async () => {
    logger
      .child("dashboard")
      .info("Dashboard viewed", { user_id: session.userId });
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Welcome, {session.username}
        </h1>
        <p className="mt-1 text-[var(--muted-foreground)]">
          Your practice sessions will live here.
        </p>
      </div>

      <Card className="border-dashed">
        <CardHeader>
          <div className="flex size-10 items-center justify-center rounded-md bg-[var(--muted)] text-[var(--primary)]">
            <Sparkles className="size-5" />
          </div>
          <CardTitle>No sessions yet</CardTitle>
          <CardDescription>
            Starting a tailored interview session arrives in the next phase.
            For now, the foundation is in place — auth, data, and logging.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-[var(--muted-foreground)]">
          Phase 0 complete: you&apos;re signed in, and every action is traced.
        </CardContent>
      </Card>
    </div>
  );
}
