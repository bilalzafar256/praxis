import { z } from "zod";

import { generateStructured } from "@/lib/ai/generate";
import { CLASSIFIER_MODEL } from "@/lib/ai/provider";

export const classificationSchema = z.object({
  correctness: z.number().min(0).max(5),
  depth: z.number().min(0).max(5),
  signal: z.number().min(0).max(5),
  verdict: z.enum(["probe_weakness", "probe_strength", "move_on"]),
  followUpQuestion: z.string().nullable(),
});

export type Classification = z.infer<typeof classificationSchema>;

const SYSTEM = `You are a sharp technical interviewer deciding, in real time, whether to ask
ONE follow-up before moving on. Score the answer on correctness, depth, and signal (0–5).
Then pick a verdict:
- "probe_strength": the answer is strong or interesting — push further to explore the
  edge of their knowledge. PREFER THIS when the answer is good; probing strengths is more
  engaging than relentlessly drilling weaknesses.
- "probe_weakness": the answer has a clear, addressable gap worth one sharp probe.
- "move_on": the answer is adequate-but-unremarkable, or already fully explored — no probe.
When probing, write a single, specific follow-up question (one sentence). For "move_on",
set followUpQuestion to null.`;

/**
 * Fast Haiku classifier (PRD Phase 3): scores an answer and decides whether to
 * probe. Biased toward probing strong answers. Returns null follow-up on move_on.
 */
export function classifyAnswer(input: {
  question: string;
  answer: string;
  questionType: string;
  userId: string;
  sessionId: string;
}): Promise<Classification> {
  return generateStructured({
    purpose: "answer_classification",
    model: CLASSIFIER_MODEL,
    schema: classificationSchema,
    system: SYSTEM,
    userId: input.userId,
    sessionId: input.sessionId,
    prompt: `Question (${input.questionType}):\n${input.question}\n\nCandidate's answer:\n${input.answer}`,
  });
}
