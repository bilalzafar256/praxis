import { Inngest } from "inngest";

import { logger } from "@/lib/observability/logger";

/**
 * Inngest client for the async post-session evaluation pipeline (PRD Phase 4).
 * In production (Vercel) events go to Inngest Cloud; locally they go to the
 * Inngest dev server. When neither is reachable, callers fall back to inline
 * evaluation — so the app works without Inngest configured.
 */
export const inngest = new Inngest({ id: "praxis" });

export const SESSION_COMPLETED = "session/completed";
export const SESSION_EVALUATED = "session/evaluated";

export interface SessionCompletedData {
  sessionId: string;
  userId: string;
}

/** Send an event, returning whether it was accepted (false → fall back inline). */
export async function trySend(
  name: string,
  data: Record<string, unknown>,
): Promise<boolean> {
  try {
    await inngest.send({ name, data });
    return true;
  } catch (err) {
    logger.child("inngest").warn("Event send failed", {
      name,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}
