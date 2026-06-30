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
  const questionTurns = turns.filter((t) => t.kind === "core_question");
  const answerByParent = new Map(
    turns
      .filter((t) => t.kind === "user_answer" && t.parentTurnId)
      .map((a) => [a.parentTurnId!, a]),
  );

  const messages: ChatMessage[] = [];
  let current: CurrentQuestion | null = null;
  questionTurns.forEach((q, i) => {
    const answer = answerByParent.get(q.id);
    if (answer) {
      messages.push({ id: q.id, role: "question", content: q.content });
      messages.push({ id: answer.id, role: "answer", content: answer.content });
    } else if (!current) {
      current = {
        turnId: q.id,
        sequence: q.sequence,
        prompt: q.content,
        number: i + 1,
      };
    }
  });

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
        total={questionTurns.length}
        answered={answerByParent.size}
      />
    </div>
  );
}
