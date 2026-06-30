import { getDb } from "@/lib/db";
import { events } from "@/lib/db/schema";

/**
 * Domain event log. These are the product questions you answer with SQL later
 * (how many sessions completed, which topics drive follow-ups, …). Distinct
 * from Axiom logs, which are for debugging/operational analysis.
 */
export type EventName =
  | "login"
  | "logout"
  | "login_failed"
  | "session_started"
  | "question_answered"
  | "follow_up_triggered"
  | "session_completed"
  | "evaluation_viewed"
  | "cv_uploaded"
  | "jd_provided";

export async function recordEvent(
  eventName: EventName,
  options: { userId?: string | null; properties?: Record<string, unknown> } = {},
): Promise<void> {
  const db = getDb();
  await db.insert(events).values({
    eventName,
    userId: options.userId ?? null,
    properties: options.properties ?? {},
  });
}
