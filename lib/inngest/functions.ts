import { findSessionById } from "@/lib/db/repositories/sessions";
import { evaluateSession } from "@/lib/sessions/evaluator";
import { logger } from "@/lib/observability/logger";

import { inngest, SESSION_COMPLETED, type SessionCompletedData } from "./client";

/**
 * Async post-session evaluation (PRD Phase 4). Triggered when a session is
 * finished: evaluates every answered turn against its rubric, aggregates, runs
 * the JD gap analysis when eligible, and writes the report — all inside
 * evaluateSession, which the inline fallback also calls. The step makes the work
 * durable and idempotent (re-runs no-op once the session is completed).
 */
export const evaluateSessionFn = inngest.createFunction(
  {
    id: "session-evaluate",
    name: "Evaluate completed session",
    retries: 2,
    triggers: [{ event: SESSION_COMPLETED }],
  },
  async ({ event, step }) => {
    const { sessionId, userId } = event.data as SessionCompletedData;

    await step.run("evaluate-and-report", async () => {
      const session = await findSessionById(sessionId, userId);
      if (!session) {
        logger.child("inngest").warn("Session not found for evaluation", {
          session_id: sessionId,
        });
        return;
      }
      if (session.status === "completed") return; // idempotent
      await evaluateSession(session);
    });

    return { sessionId };
  },
);
