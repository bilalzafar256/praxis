import { generateStructured } from "@/lib/ai/generate";
import type { JdExtraction } from "@/lib/extraction/schemas";

import { gapAnalysisSchema, type GapAnalysis, type ReportAnswer } from "./types";

/** Eligibility (PRD Phase 4): JD present and a session long enough to give signal. */
export const GAP_ANALYSIS_MIN_QUESTIONS = 8;

const SYSTEM = `You are a career coach producing a focused study plan after a practice interview.
Cross-reference the target role's requirements against how the candidate actually performed.
Rank concrete things to study (most important first), each mapping back to a specific JD
requirement the candidate covered weakly or not at all. Be specific and actionable — name
the topic and why it matters for THIS role. Do not invent requirements not in the JD.`;

/**
 * JD gap analysis: ranks what to study next by comparing the JD's requirements
 * to session coverage and scores. Returns null when ineligible.
 */
export async function analyzeJdGap(input: {
  jd: JdExtraction;
  targetQuestionCount: number;
  answers: { topic: string; questionType: string; score: number }[];
  userId: string;
  sessionId: string;
}): Promise<GapAnalysis | null> {
  if (input.targetQuestionCount < GAP_ANALYSIS_MIN_QUESTIONS) return null;

  const coverage = input.answers
    .map((a) => `- ${a.topic} (${a.questionType}): scored ${a.score}/100`)
    .join("\n");

  return generateStructured({
    purpose: "jd_gap_analysis",
    schema: gapAnalysisSchema,
    system: SYSTEM,
    userId: input.userId,
    sessionId: input.sessionId,
    prompt: `Target role:\nTitle: ${input.jd.title ?? "n/a"} (seniority: ${input.jd.seniority})\nStack (most important first): ${input.jd.stack.join(", ")}\nRequired skills: ${input.jd.requiredSkills.join(", ")}\nResponsibilities: ${input.jd.responsibilities.join("; ")}\n\nSession coverage and scores:\n${coverage}\n\nProduce a ranked study list (3–6 items) of what this candidate should study next to close the gap to this role.`,
  });
}

/** Helper to surface gap items already shaped for the report UI. */
export type { ReportAnswer };
