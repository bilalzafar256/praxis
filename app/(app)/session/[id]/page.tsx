import { notFound, redirect } from "next/navigation";

import {
  SessionChat,
  type ChatMessage,
  type CurrentQuestion,
} from "@/components/session/session-chat";
import { getSession } from "@/lib/auth/session";
import { findSessionById, getTurns } from "@/lib/db/repositories/sessions";

export default async function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const auth = await getSession();
  if (!auth.userId) redirect("/login");

  const session = await findSessionById(id, auth.userId);
  if (!session) notFound();
  if (session.status === "completed") redirect(`/session/${id}/report`);

  const turns = await getTurns(id);
  // Core and follow-up questions, already ordered by sequence (interleaved).
  const questionTurns = turns.filter(
    (t) => t.kind === "core_question" || t.kind === "follow_up_question",
  );
  const totalCore = questionTurns.filter(
    (t) => t.kind === "core_question",
  ).length;
  const answerByParent = new Map(
    turns
      .filter((t) => t.kind === "user_answer" && t.parentTurnId)
      .map((a) => [a.parentTurnId!, a]),
  );

  const messages: ChatMessage[] = [];
  let current: CurrentQuestion | null = null;
  let coreNumber = 0;
  let answeredCore = 0;

  for (const q of questionTurns) {
    const isFollowUp = q.kind === "follow_up_question";
    if (!isFollowUp) coreNumber += 1;
    const label = isFollowUp ? "Follow-up" : `Question ${coreNumber} of ${totalCore}`;
    const answer = answerByParent.get(q.id);

    if (answer) {
      if (!isFollowUp) answeredCore += 1;
      messages.push({
        id: q.id,
        role: "question",
        isFollowUp,
        content: isFollowUp ? q.content : `**${label}**\n\n${q.content}`,
      });
      messages.push({ id: answer.id, role: "answer", content: answer.content });
    } else if (!current) {
      current = {
        turnId: q.id,
        sequence: q.sequence,
        prompt: q.content,
        label,
        isFollowUp,
      };
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-[var(--muted-foreground)]">Practice session</p>
        <h1 className="text-2xl font-bold tracking-tight">
          {session.topicString}
        </h1>
      </div>
      <SessionChat
        sessionId={id}
        messages={messages}
        current={current}
        total={totalCore}
        answered={answeredCore}
      />
    </div>
  );
}
