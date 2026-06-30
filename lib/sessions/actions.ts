"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getSession } from "@/lib/auth/session";
import { recordEvent } from "@/lib/db/repositories/events";
import {
  appendAnswer,
  createSessionWithQuestions,
  findSessionById,
} from "@/lib/db/repositories/sessions";
import { logger } from "@/lib/observability/logger";
import { withServerContext } from "@/lib/observability/server";

import { evaluateSession } from "./evaluator";
import { planSession } from "./planner";

const log = logger.child("session.actions");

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
});

export async function startSession(input: {
  topicString: string;
  targetQuestionCount: number;
}): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Enter a topic and a question count between 3 and 30." };
  }

  let sessionId: string;
  try {
    sessionId = await withServerContext(async () => {
      const questions = await planSession({
        userId,
        topicString: parsed.data.topicString,
        targetQuestionCount: parsed.data.targetQuestionCount,
      });
      const session = await createSessionWithQuestions({
        userId,
        topicString: parsed.data.topicString,
        targetQuestionCount: questions.length,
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
      await appendAnswer({
        sessionId: parsed.data.sessionId,
        questionSequence: parsed.data.questionSequence,
        parentTurnId: parsed.data.questionTurnId,
        content: parsed.data.content,
      });
      await recordEvent("question_answered", {
        userId,
        properties: { session_id: parsed.data.sessionId },
      });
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
      if (session.status === "in_progress") {
        log.info("Evaluating session", { session_id: sessionId });
        await evaluateSession(session);
        await recordEvent("session_completed", {
          userId,
          properties: { session_id: sessionId },
        });
      }
    });
  } catch (err) {
    log.error("Failed to evaluate session", err);
    return { error: "Evaluation failed. Please try again in a moment." };
  }

  redirect(`/session/${sessionId}/report`);
}
