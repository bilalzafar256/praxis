import { recordEvent } from "@/lib/db/repositories/events";
import { findQuestionsByIds } from "@/lib/db/repositories/question-bank";
import { insertFollowUp, SEQ_STEP } from "@/lib/db/repositories/sessions";
import type { Session, SessionTurn } from "@/lib/db/schema";
import { logger } from "@/lib/observability/logger";

import { classifyAnswer } from "./classifier";
import { resolveQuestionMeta } from "./evaluator";

const log = logger.child("followups");

const PER_QUESTION_CAP = 2;

/** The core-question block a turn belongs to (core seq = block start). */
function coreBlock(sequence: number): number {
  return Math.floor(sequence / SEQ_STEP) * SEQ_STEP;
}

/**
 * After an answer, decide whether to probe with one adaptive follow-up (PRD
 * Phase 3). Honours the per-question cap (2) and the session follow-up budget,
 * and biases toward probing strong answers. Best-effort: failures are swallowed
 * so they never block the session.
 */
export async function maybeAddFollowUp(input: {
  session: Session;
  turns: SessionTurn[];
  answeredQuestionTurn: SessionTurn;
  answerTurn: SessionTurn;
}): Promise<SessionTurn | null> {
  const { session, turns, answeredQuestionTurn, answerTurn } = input;
  const block = coreBlock(answeredQuestionTurn.sequence);

  const followUps = turns.filter((t) => t.kind === "follow_up_question");
  const inBlock = followUps.filter((t) => coreBlock(t.sequence) === block);

  if (inBlock.length >= PER_QUESTION_CAP) return null; // per-question cap
  if (followUps.length >= session.followUpBudget) return null; // session budget

  const coreTurn =
    turns.find((t) => t.kind === "core_question" && t.sequence === block) ??
    answeredQuestionTurn;

  const bankItems = coreTurn.questionBankId
    ? await findQuestionsByIds([coreTurn.questionBankId])
    : [];
  const meta = resolveQuestionMeta(coreTurn, bankItems[0]);

  try {
    const classification = await classifyAnswer({
      question: answeredQuestionTurn.content,
      answer: answerTurn.content,
      questionType: meta.questionType,
      userId: session.userId,
      sessionId: session.id,
    });

    if (classification.verdict === "move_on" || !classification.followUpQuestion) {
      return null;
    }

    const sequence = block + 3 + inBlock.length * 2;
    const followUp = await insertFollowUp({
      sessionId: session.id,
      sequence,
      parentAnswerTurnId: answerTurn.id,
      content: classification.followUpQuestion,
      metadata: {
        topic: meta.topic,
        questionType: meta.questionType,
        modelAnswerPoints: [],
      },
    });

    await recordEvent("follow_up_triggered", {
      userId: session.userId,
      properties: {
        session_id: session.id,
        verdict: classification.verdict,
      },
    });
    log.info("Follow-up added", {
      session_id: session.id,
      verdict: classification.verdict,
    });
    return followUp;
  } catch (err) {
    log.warn("Classifier failed; skipping follow-up", {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}
