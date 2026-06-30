import { z } from "zod";

import { generateStructured } from "@/lib/ai/generate";
import { findJdById } from "@/lib/db/repositories/job-descriptions";
import { findQuestionsByIds } from "@/lib/db/repositories/question-bank";
import { findActiveRubric } from "@/lib/db/repositories/rubrics";
import {
  completeSession,
  getTurns,
  setTurnEvaluation,
} from "@/lib/db/repositories/sessions";
import type { QuestionBankItem, Session, SessionTurn } from "@/lib/db/schema";
import type { JdExtraction } from "@/lib/extraction/schemas";
import { SESSION_EVALUATED, trySend } from "@/lib/inngest/client";
import { logger } from "@/lib/observability/logger";

import { analyzeJdGap } from "./gap-analysis";

import {
  answerEvaluationSchema,
  type AnswerEvaluation,
  type ReportAnswer,
  type SessionReport,
  type TopicBreakdown,
} from "./types";

const log = logger.child("evaluator");

const rubricCriteriaSchema = z.array(
  z.object({
    key: z.string(),
    label: z.string(),
    description: z.string(),
    weight: z.number(),
  }),
);

const FALLBACK_CRITERIA = [
  { key: "correctness", label: "Correctness", description: "Is the answer accurate?", weight: 0.6 },
  { key: "clarity", label: "Clarity", description: "Is it clear and well-structured?", weight: 0.4 },
];

const SYSTEM = `You are a fair, specific technical interviewer evaluating one answer.
Score each rubric criterion from 0 (no signal) to 5 (excellent) and justify briefly.
Be concrete: cite what the candidate said. Strengths and gaps must be specific, not
generic. The model answer should be a tight paragraph a strong candidate would give.`;

/** Weighted 0–5 → 0–100 using the rubric's criterion weights (matched by key). */
function scoreAnswer(
  evaluation: AnswerEvaluation,
  criteria: { key: string; weight: number }[],
): number {
  const byKey = new Map(evaluation.criteria.map((c) => [c.key, c.score]));
  let weighted = 0;
  let totalWeight = 0;
  for (const c of criteria) {
    const score = byKey.get(c.key) ?? 0;
    weighted += score * c.weight;
    totalWeight += c.weight;
  }
  if (totalWeight === 0) return 0;
  return Math.round((weighted / (totalWeight * 5)) * 100);
}

export interface ResolvedQuestionMeta {
  topic: string;
  questionType: string;
  modelAnswerPoints: string[];
}

/** A question turn carries either a bank id or inline generated metadata. */
export function resolveQuestionMeta(
  questionTurn: SessionTurn,
  bankItem: QuestionBankItem | undefined,
): ResolvedQuestionMeta {
  if (bankItem) {
    return {
      topic: bankItem.topic,
      questionType: bankItem.questionType,
      modelAnswerPoints: Array.isArray(bankItem.modelAnswerPoints)
        ? (bankItem.modelAnswerPoints as string[])
        : [],
    };
  }
  const meta = questionTurn.metadata as ResolvedQuestionMeta | null;
  return {
    topic: meta?.topic ?? "general",
    questionType: meta?.questionType ?? "conceptual",
    modelAnswerPoints: Array.isArray(meta?.modelAnswerPoints)
      ? meta!.modelAnswerPoints
      : [],
  };
}

async function evaluateOne(
  session: Session,
  questionTurn: SessionTurn,
  answerTurn: SessionTurn,
  meta: ResolvedQuestionMeta,
): Promise<ReportAnswer> {
  const questionType = meta.questionType as Parameters<
    typeof findActiveRubric
  >[0];
  const rubric = await findActiveRubric(questionType);
  const criteria = rubric
    ? rubricCriteriaSchema.parse(rubric.criteria)
    : FALLBACK_CRITERIA;
  const rubricVersion = rubric?.version ?? 0;

  const modelPoints = meta.modelAnswerPoints;

  const rubricText = criteria
    .map((c) => `- ${c.key} (${c.label}): ${c.description}`)
    .join("\n");

  const evaluation = await generateStructured({
    purpose: "rubric_evaluation",
    schema: answerEvaluationSchema,
    system: SYSTEM,
    userId: session.userId,
    sessionId: session.id,
    prompt: `Question (${questionType}):\n${questionTurn.content}\n\nMust-hit points:\n${modelPoints.map((p) => `- ${p}`).join("\n") || "(none provided)"}\n\nCandidate's answer:\n${answerTurn.content}\n\nScore each rubric criterion (return one entry per criterion, using these exact keys):\n${rubricText}`,
  });

  const score = scoreAnswer(evaluation, criteria);

  await setTurnEvaluation(answerTurn.id, {
    rubricVersion,
    score,
    ...evaluation,
  });

  return {
    questionTurnId: questionTurn.id,
    answerTurnId: answerTurn.id,
    topic: meta.topic,
    questionType,
    rubricVersion,
    question: questionTurn.content,
    answer: answerTurn.content,
    score,
    evaluation,
  };
}

/**
 * Synchronous post-session evaluation (PRD Phase 1): one Claude call per answered
 * question, aggregated into a report written to sessions.report_json. Inngest
 * fan-out + JD gap analysis arrive in Phase 4.
 */
export async function evaluateSession(
  session: Session,
): Promise<SessionReport> {
  const turns = await getTurns(session.id);
  // Both core and follow-up questions are graded.
  const questionTurns = turns.filter(
    (t) => t.kind === "core_question" || t.kind === "follow_up_question",
  );
  const answerTurns = turns.filter((t) => t.kind === "user_answer");
  const answerByParent = new Map(
    answerTurns.filter((a) => a.parentTurnId).map((a) => [a.parentTurnId!, a]),
  );

  const pairs = questionTurns
    .map((q) => ({ question: q, answer: answerByParent.get(q.id) }))
    .filter((p): p is { question: SessionTurn; answer: SessionTurn } =>
      Boolean(p.answer),
    );

  const questionIds = questionTurns
    .map((q) => q.questionBankId)
    .filter((id): id is string => Boolean(id));
  const bankItems = await findQuestionsByIds(questionIds);
  const bankById = new Map(bankItems.map((q) => [q.id, q]));

  log.info("Evaluating session", { session_id: session.id, answers: pairs.length });

  const answers = await Promise.all(
    pairs.map((p) =>
      evaluateOne(
        session,
        p.question,
        p.answer,
        resolveQuestionMeta(
          p.question,
          p.question.questionBankId
            ? bankById.get(p.question.questionBankId)
            : undefined,
        ),
      ),
    ),
  );

  const overallScore =
    answers.length === 0
      ? 0
      : Math.round(answers.reduce((s, a) => s + a.score, 0) / answers.length);

  // Per-topic rollup.
  const topicMap = new Map<string, { total: number; count: number }>();
  for (const a of answers) {
    const t = topicMap.get(a.topic) ?? { total: 0, count: 0 };
    t.total += a.score;
    t.count += 1;
    topicMap.set(a.topic, t);
  }
  const topicBreakdown: TopicBreakdown[] = [...topicMap.entries()].map(
    ([topic, { total, count }]) => ({
      topic,
      averageScore: Math.round(total / count),
      count,
    }),
  );

  // JD gap analysis (Phase 4): eligible when a JD is linked and the session is
  // long enough to give signal.
  let gapAnalysis: SessionReport["gapAnalysis"] = null;
  if (session.jdId) {
    const jdRow = await findJdById(session.jdId, session.userId);
    const jd = jdRow?.structuredJson as JdExtraction | undefined;
    if (jd) {
      gapAnalysis = await analyzeJdGap({
        jd,
        targetQuestionCount: session.targetQuestionCount,
        answers: answers.map((a) => ({
          topic: a.topic,
          questionType: a.questionType,
          score: a.score,
        })),
        userId: session.userId,
        sessionId: session.id,
      });
    }
  }

  const report: SessionReport = {
    overallScore,
    answers,
    topicBreakdown,
    gapAnalysis,
    generatedAt: new Date().toISOString(),
  };

  await completeSession({
    id: session.id,
    userId: session.userId,
    overallScore,
    reportJson: report,
  });

  await trySend(SESSION_EVALUATED, {
    sessionId: session.id,
    userId: session.userId,
    overallScore,
  });

  log.info("Session evaluated", {
    session_id: session.id,
    overall_score: overallScore,
    gap_items: gapAnalysis?.studyItems.length ?? 0,
  });

  return report;
}
