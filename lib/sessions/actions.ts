"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getSession } from "@/lib/auth/session";
import { findCvById } from "@/lib/db/repositories/cvs";
import { recordEvent } from "@/lib/db/repositories/events";
import { findJdById } from "@/lib/db/repositories/job-descriptions";
import {
  appendAnswer,
  createSessionWithQuestions,
  findSessionById,
  getTurns,
  updateSessionStatus,
} from "@/lib/db/repositories/sessions";
import type { CvExtraction, JdExtraction } from "@/lib/extraction/schemas";
import { SESSION_COMPLETED, trySend } from "@/lib/inngest/client";
import { logger } from "@/lib/observability/logger";
import { withServerContext } from "@/lib/observability/server";

import { evaluateSession } from "./evaluator";
import { maybeAddFollowUp } from "./followups";
import { planSession } from "./planner";

const log = logger.child("session.actions");

/** Follow-up budget scales with length, capped at 6 (PRD Phase 3). */
function followUpBudget(targetCount: number): number {
  return Math.min(6, Math.max(2, Math.floor(targetCount / 2)));
}

/** User-facing failures are returned, not thrown; success paths redirect. */
export type ActionResult = { error: string } | undefined;

async function requireUserId(): Promise<string> {
  const session = await getSession();
  if (!session.userId) {
    redirect("/login");
  }
  return session.userId;
}

const startSchema = z.object({
  topicString: z.string().trim().min(2).max(120),
  targetQuestionCount: z.number().int().min(3).max(30),
  cvId: z.string().uuid().optional(),
  jdId: z.string().uuid().optional(),
});

export async function startSession(input: {
  topicString: string;
  targetQuestionCount: number;
  cvId?: string;
  jdId?: string;
}): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Enter a topic and a question count between 3 and 30." };
  }

  let sessionId: string;
  try {
    sessionId = await withServerContext(async () => {
      // Load CV/JD context for a tailored plan (Phase 2).
      let cv: CvExtraction | null = null;
      let jd: JdExtraction | null = null;
      if (parsed.data.cvId) {
        const row = await findCvById(parsed.data.cvId, userId);
        cv = (row?.structuredJson as CvExtraction | undefined) ?? null;
      }
      if (parsed.data.jdId) {
        const row = await findJdById(parsed.data.jdId, userId);
        jd = (row?.structuredJson as JdExtraction | undefined) ?? null;
      }

      const questions = await planSession({
        userId,
        topicString: parsed.data.topicString,
        targetQuestionCount: parsed.data.targetQuestionCount,
        cv,
        jd,
      });
      const session = await createSessionWithQuestions({
        userId,
        topicString: parsed.data.topicString,
        targetQuestionCount: questions.length,
        followUpBudget: followUpBudget(parsed.data.targetQuestionCount),
        cvId: parsed.data.cvId ?? null,
        jdId: parsed.data.jdId ?? null,
        questions,
      });
      await recordEvent("session_started", {
        userId,
        properties: { session_id: session.id, topic: parsed.data.topicString },
      });
      log.info("Session started", {
        session_id: session.id,
        topic: parsed.data.topicString,
        questions: questions.length,
      });
      return session.id;
    });
  } catch (err) {
    log.error("Failed to start session", err);
    return { error: "Couldn't start the session. Please try again." };
  }

  redirect(`/session/${sessionId}`);
}

const answerSchema = z.object({
  sessionId: z.string().uuid(),
  questionTurnId: z.string().uuid(),
  questionSequence: z.number().int().min(0),
  content: z.string().trim().min(1).max(8000),
});

export async function submitAnswer(input: {
  sessionId: string;
  questionTurnId: string;
  questionSequence: number;
  content: string;
}): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Your answer can't be empty." };
  }

  try {
    await withServerContext(async () => {
      const session = await findSessionById(parsed.data.sessionId, userId);
      if (!session || session.status !== "in_progress") {
        throw new Error("Session not found or already completed.");
      }
      const answerTurn = await appendAnswer({
        sessionId: parsed.data.sessionId,
        questionSequence: parsed.data.questionSequence,
        parentTurnId: parsed.data.questionTurnId,
        content: parsed.data.content,
      });
      await recordEvent("question_answered", {
        userId,
        properties: { session_id: parsed.data.sessionId },
      });

      // Adaptive follow-up (Phase 3): classify the answer and maybe probe.
      const turns = await getTurns(parsed.data.sessionId);
      const answeredQuestionTurn = turns.find(
        (t) => t.id === parsed.data.questionTurnId,
      );
      if (answeredQuestionTurn) {
        await maybeAddFollowUp({
          session,
          turns,
          answeredQuestionTurn,
          answerTurn,
        });
      }
    });
  } catch (err) {
    log.error("Failed to record answer", err);
    return { error: "Couldn't save your answer. Please try again." };
  }

  revalidatePath(`/session/${input.sessionId}`);
  return undefined;
}

export async function finishSession(sessionId: string): Promise<ActionResult> {
  const userId = await requireUserId();

  try {
    await withServerContext(async () => {
      const session = await findSessionById(sessionId, userId);
      if (!session) {
        throw new Error("Session not found.");
      }
      if (session.status !== "in_progress") return;

      // Mark evaluating, then hand off to the async pipeline. If Inngest isn't
      // reachable (e.g. local dev without the dev server), evaluate inline so
      // the app still works.
      await updateSessionStatus(sessionId, userId, "evaluating");
      await recordEvent("session_completed", {
        userId,
        properties: { session_id: sessionId },
      });

      const queued = await trySend(SESSION_COMPLETED, { sessionId, userId });
      if (queued) {
        log.info("Evaluation enqueued (async)", { session_id: sessionId });
      } else {
        log.info("Evaluating inline (no Inngest)", { session_id: sessionId });
        await evaluateSession({ ...session, status: "evaluating" });
      }
    });
  } catch (err) {
    log.error("Failed to finish session", err);
    return { error: "Couldn't finish the session. Please try again." };
  }

  redirect(`/session/${sessionId}/report`);
}

/** Re-run evaluation for a session stuck in 'evaluating' (error recovery). */
export async function retryEvaluation(
  sessionId: string,
): Promise<ActionResult> {
  const userId = await requireUserId();
  try {
    await withServerContext(async () => {
      const session = await findSessionById(sessionId, userId);
      if (!session) throw new Error("Session not found.");
      if (session.status === "completed") return; // nothing to do

      await updateSessionStatus(sessionId, userId, "evaluating");
      const queued = await trySend(SESSION_COMPLETED, { sessionId, userId });
      if (!queued) {
        await evaluateSession({ ...session, status: "evaluating" });
      }
    });
  } catch (err) {
    log.error("Retry evaluation failed", err);
    return { error: "Retry failed. Please try again in a moment." };
  }
  revalidatePath(`/session/${sessionId}/report`);
  return undefined;
}
