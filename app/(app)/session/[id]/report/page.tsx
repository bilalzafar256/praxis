import { notFound, redirect } from "next/navigation";

import { ReportView } from "@/components/session/report-view";
import { getSession } from "@/lib/auth/session";
import { recordEvent } from "@/lib/db/repositories/events";
import { findSessionById } from "@/lib/db/repositories/sessions";
import type { SessionReport } from "@/lib/sessions/types";

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const auth = await getSession();
  if (!auth.userId) redirect("/login");

  const session = await findSessionById(id, auth.userId);
  if (!session) notFound();
  if (session.status !== "completed" || !session.reportJson) {
    redirect(`/session/${id}`);
  }

  await recordEvent("evaluation_viewed", {
    userId: auth.userId,
    properties: { session_id: id },
  });

  return (
    <ReportView
      report={session.reportJson as SessionReport}
      topic={session.topicString ?? "Practice session"}
    />
  );
}
