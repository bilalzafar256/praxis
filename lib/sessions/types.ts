import { z } from "zod";

/**
 * Shapes for the synchronous Phase 1 evaluation. Stored on
 * session_turns.evaluation_json (per answer) and sessions.report_json (rolled up).
 */

export const criterionScoreSchema = z.object({
  key: z.string(),
  label: z.string(),
  score: z.number().min(0).max(5),
  comment: z.string(),
});

/** Per-answer evaluation returned by one rubric_evaluation call. */
export const answerEvaluationSchema = z.object({
  criteria: z.array(criterionScoreSchema).min(1),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  modelAnswer: z.string(),
});

export type AnswerEvaluation = z.infer<typeof answerEvaluationSchema>;

/** One entry per answered question in the report. */
export interface ReportAnswer {
  questionTurnId: string;
  answerTurnId: string;
  topic: string;
  questionType: string;
  rubricVersion: number;
  question: string;
  answer: string;
  score: number; // 0–100, weighted across criteria
  evaluation: AnswerEvaluation;
}

export interface TopicBreakdown {
  topic: string;
  averageScore: number; // 0–100
  count: number;
}

export interface SessionReport {
  overallScore: number; // 0–100
  answers: ReportAnswer[];
  topicBreakdown: TopicBreakdown[];
  generatedAt: string;
}
