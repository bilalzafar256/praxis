import { and, desc, eq, isNull } from "drizzle-orm";

import { getDb } from "@/lib/db";
import {
  sessions,
  sessionTurns,
  type Session,
  type SessionTurn,
} from "@/lib/db/schema";

/**
 * Sequence convention (Phase 1): question for index i lives at sequence 2*i,
 * its answer at 2*i+1. Ordering by sequence yields Q0, A0, Q1, A1, … Follow-ups
 * (Phase 3) slot in above the answer's sequence.
 *
 * Neon's HTTP driver has no interactive transactions, so creation does one
 * `INSERT … returning` for the session then one multi-row insert for the
 * question turns — each statement is atomic on its own.
 */

export interface QuestionMetadata {
  topic: string;
  questionType: string;
  modelAnswerPoints: string[];
}

export interface PlannedQuestion {
  prompt: string;
  /** Bank id, or null for an LLM-generated (CV/JD-specific) question. */
  questionBankId: string | null;
  /** Set for generated questions so the evaluator knows topic/type/points. */
  metadata?: QuestionMetadata | null;
}

/**
 * Core question i lives at sequence i*SEQ_STEP; its answer at +1; follow-ups
 * (Phase 3) at +2, +3, … leaving room to interleave without renumbering.
 */
export const SEQ_STEP = 100;

export async function createSessionWithQuestions(input: {
  userId: string;
  topicString: string;
  targetQuestionCount: number;
  followUpBudget: number;
  cvId?: string | null;
  jdId?: string | null;
  questions: PlannedQuestion[];
}): Promise<Session> {
  const db = getDb();
  const [session] = await db
    .insert(sessions)
    .values({
      userId: input.userId,
      topicString: input.topicString,
      targetQuestionCount: input.targetQuestionCount,
      followUpBudget: input.followUpBudget,
      cvId: input.cvId ?? null,
      jdId: input.jdId ?? null,
      status: "in_progress",
    })
    .returning();
  if (!session) {
    throw new Error("Failed to create session.");
  }

  await db.insert(sessionTurns).values(
    input.questions.map((q, i) => ({
      sessionId: session.id,
      sequence: i * SEQ_STEP,
      kind: "core_question" as const,
      content: q.prompt,
      questionBankId: q.questionBankId,
      metadata: q.questionBankId ? null : (q.metadata ?? null),
    })),
  );

  return session;
}

/** Ownership-checked fetch — never returns another user's session. */
export async function findSessionById(
  id: string,
  userId: string,
): Promise<Session | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.id, id),
        eq(sessions.userId, userId),
        isNull(sessions.deletedAt),
      ),
    )
    .limit(1);
  return rows[0];
}

export async function getTurns(sessionId: string): Promise<SessionTurn[]> {
  const db = getDb();
  return db
    .select()
    .from(sessionTurns)
    .where(eq(sessionTurns.sessionId, sessionId))
    .orderBy(sessionTurns.sequence);
}

/** Append a user answer linked to its question turn. */
export async function appendAnswer(input: {
  sessionId: string;
  questionSequence: number;
  parentTurnId: string;
  content: string;
}): Promise<SessionTurn> {
  const db = getDb();
  const [turn] = await db
    .insert(sessionTurns)
    .values({
      sessionId: input.sessionId,
      sequence: input.questionSequence + 1,
      kind: "user_answer",
      content: input.content,
      parentTurnId: input.parentTurnId,
    })
    .returning();
  if (!turn) {
    throw new Error("Failed to record answer.");
  }
  return turn;
}

/** Insert an adaptive follow-up question linked to the answer that triggered it. */
export async function insertFollowUp(input: {
  sessionId: string;
  sequence: number;
  parentAnswerTurnId: string;
  content: string;
  metadata: QuestionMetadata;
}): Promise<SessionTurn> {
  const db = getDb();
  const [turn] = await db
    .insert(sessionTurns)
    .values({
      sessionId: input.sessionId,
      sequence: input.sequence,
      kind: "follow_up_question",
      content: input.content,
      parentTurnId: input.parentAnswerTurnId,
      metadata: input.metadata,
    })
    .returning();
  if (!turn) {
    throw new Error("Failed to insert follow-up.");
  }
  return turn;
}

export async function setTurnEvaluation(
  turnId: string,
  evaluationJson: unknown,
): Promise<void> {
  const db = getDb();
  await db
    .update(sessionTurns)
    .set({ evaluationJson })
    .where(eq(sessionTurns.id, turnId));
}

export async function updateSessionStatus(
  id: string,
  userId: string,
  status: Session["status"],
): Promise<void> {
  const db = getDb();
  await db
    .update(sessions)
    .set({ status })
    .where(and(eq(sessions.id, id), eq(sessions.userId, userId)));
}

export async function completeSession(input: {
  id: string;
  userId: string;
  overallScore: number;
  reportJson: unknown;
}): Promise<void> {
  const db = getDb();
  await db
    .update(sessions)
    .set({
      status: "completed",
      completedAt: new Date(),
      overallScore: input.overallScore.toFixed(2),
      reportJson: input.reportJson,
    })
    .where(and(eq(sessions.id, input.id), eq(sessions.userId, input.userId)));
}

/** Dashboard history list — newest first. */
export async function listSessions(userId: string): Promise<Session[]> {
  const db = getDb();
  return db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.deletedAt)))
    .orderBy(desc(sessions.createdAt));
}
