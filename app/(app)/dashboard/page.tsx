import { ArrowRight, FileText } from "lucide-react";
import Link from "next/link";

import { StartSessionCard } from "@/components/session/start-session-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { listSessions } from "@/lib/db/repositories/sessions";
import { logger } from "@/lib/observability/logger";
import { withServerContext } from "@/lib/observability/server";

function statusLabel(status: string): { label: string; variant: "brand" | "outline" | "default" } {
  if (status === "completed") return { label: "Completed", variant: "brand" };
  if (status === "in_progress") return { label: "In progress", variant: "outline" };
  return { label: status, variant: "default" };
}

export default async function DashboardPage() {
  const auth = await getSession();
  const userId = auth.userId!;

  const sessions = await withServerContext(async () => {
    logger.child("dashboard").info("Dashboard viewed", { user_id: userId });
    return listSessions(userId);
  });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Welcome, {auth.username}
        </h1>
        <p className="mt-1 text-[var(--muted-foreground)]">
          Pick a topic and run a focused practice interview.
        </p>
      </div>

      <StartSessionCard />

      <Link href="/tailored">
        <Card className="transition-colors hover:border-[var(--primary)]">
          <CardContent className="flex items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-3">
              <FileText className="size-5 text-[var(--primary)]" />
              <div>
                <p className="font-medium">Tailored session</p>
                <p className="text-sm text-[var(--muted-foreground)]">
                  Upload a CV and paste a JD for questions tuned to both.
                </p>
              </div>
            </div>
            <ArrowRight className="size-4 text-[var(--muted-foreground)]" />
          </CardContent>
        </Card>
      </Link>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Your sessions</h2>
        {sessions.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-[var(--muted-foreground)]">
              No sessions yet. Start your first one above.
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-2">
            {sessions.map((s) => {
              const status = statusLabel(s.status);
              const href =
                s.status === "completed"
                  ? `/session/${s.id}/report`
                  : `/session/${s.id}`;
              return (
                <Link key={s.id} href={href}>
                  <Card className="transition-colors hover:border-[var(--primary)]">
                    <CardContent className="flex items-center justify-between gap-4 py-4">
                      <div className="flex flex-col gap-1">
                        <span className="font-medium">
                          {s.topicString ?? "Practice session"}
                        </span>
                        <span className="text-xs text-[var(--muted-foreground)]">
                          {s.targetQuestionCount} questions ·{" "}
                          {new Date(s.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        {s.overallScore != null ? (
                          <span className="text-lg font-bold">
                            {Math.round(Number(s.overallScore))}
                          </span>
                        ) : null}
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
