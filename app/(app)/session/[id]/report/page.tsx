import { notFound, redirect } from "next/navigation";

import { ReportPreparing } from "@/components/session/report-preparing";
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

  const topic = session.topicString ?? "Practice session";

  // Still in progress — back to the session.
  if (session.status === "in_progress") redirect(`/session/${id}`);

  // Async evaluation in flight — show the polling state.
  if (session.status !== "completed" || !session.reportJson) {
    return <ReportPreparing sessionId={id} topic={topic} />;
  }

  await recordEvent("evaluation_viewed", {
    userId: auth.userId,
    properties: { session_id: id },
  });

  return (
    <ReportView report={session.reportJson as SessionReport} topic={topic} />
  );
}
