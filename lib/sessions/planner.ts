import { z } from "zod";

import { generateStructured } from "@/lib/ai/generate";
import { findAllQuestions } from "@/lib/db/repositories/question-bank";
import type { QuestionBankItem } from "@/lib/db/schema";
import type { PlannedQuestion } from "@/lib/db/repositories/sessions";
import { logger } from "@/lib/observability/logger";

const log = logger.child("planner");

const plannerOutputSchema = z.object({
  questionIds: z.array(z.string()),
});

const SYSTEM = `You are an interview planner for a software-engineering practice tool.
Given a candidate's requested topic and a pool of vetted questions, select the set
that best matches the topic and seniority, ordered as a real interview would flow:
warm up, build depth, and (when relevant) close with a behavioral question. Prefer
variety in question type and a difficulty curve appropriate to the requested level.
Return only ids from the provided pool.`;

/**
 * Synchronous planner (PRD Phase 1): one Claude call picks question ids from the
 * bank for the given topic string and count. Output is validated against the
 * bank; any shortfall is back-filled deterministically so a session always has
 * exactly the requested number of questions.
 */
export async function planSession(input: {
  userId: string;
  topicString: string;
  targetQuestionCount: number;
}): Promise<PlannedQuestion[]> {
  const pool = await findAllQuestions();
  if (pool.length === 0) {
    throw new Error("Question bank is empty — run `pnpm db:seed`.");
  }

  const count = Math.min(input.targetQuestionCount, pool.length);
  const byId = new Map(pool.map((q) => [q.id, q]));

  const candidates = pool
    .map(
      (q) =>
        `- ${q.id} | topic=${q.topic} | level=${q.difficulty} | type=${q.questionType} | ${q.prompt}`,
    )
    .join("\n");

  let selectedIds: string[] = [];
  try {
    const result = await generateStructured({
      purpose: "question_planning",
      schema: plannerOutputSchema,
      system: SYSTEM,
      userId: input.userId,
      prompt: `Requested topic: "${input.topicString}"\nNumber of questions: ${count}\n\nQuestion pool:\n${candidates}\n\nSelect exactly ${count} question ids, ordered for the interview flow.`,
    });
    selectedIds = result.questionIds.filter((id) => byId.has(id));
  } catch (err) {
    // Planner is best-effort; fall back to a deterministic selection.
    log.warn("Planner LLM call failed; using fallback selection", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // De-dupe while preserving order.
  const ordered: QuestionBankItem[] = [];
  const seen = new Set<string>();
  for (const id of selectedIds) {
    if (!seen.has(id)) {
      seen.add(id);
      ordered.push(byId.get(id)!);
    }
  }

  // Back-fill from the pool if the model under-selected.
  if (ordered.length < count) {
    for (const q of pool) {
      if (ordered.length >= count) break;
      if (!seen.has(q.id)) {
        seen.add(q.id);
        ordered.push(q);
      }
    }
  }

  return ordered
    .slice(0, count)
    .map((q) => ({ prompt: q.prompt, questionBankId: q.id }));
}
