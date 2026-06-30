import { eq, inArray, sql } from "drizzle-orm";

import { getDb } from "@/lib/db";
import {
  cvs,
  events,
  jobDescriptions,
  llmInvocations,
  sessions,
  sessionTurns,
  users,
} from "@/lib/db/schema";

/**
 * GDPR + retention operations (PRD Phase 5). Soft-delete sets deleted_at and
 * nulls personal-data columns immediately; a nightly hard-delete purges rows
 * after 30 days. Retention sweeps unused CVs/JDs after 90 days of inactivity.
 *
 * Neon's HTTP driver has no interactive transactions, so this runs as a sequence
 * of atomic statements — acceptable here since each is idempotent.
 */

/** Cascading soft-delete: anonymise the account and all user-generated content. */
export async function softDeleteAccount(userId: string): Promise<void> {
  const db = getDb();
  const now = new Date();

  const userSessions = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.userId, userId));
  const sessionIds = userSessions.map((s) => s.id);

  if (sessionIds.length > 0) {
    // Null the personal content of every answer/question turn.
    await db
      .update(sessionTurns)
      .set({ content: "" })
      .where(inArray(sessionTurns.sessionId, sessionIds));
  }

  await db
    .update(sessions)
    .set({ deletedAt: now, topicString: null, reportJson: null })
    .where(eq(sessions.userId, userId));

  await db
    .update(cvs)
    .set({ deletedAt: now, filename: "", rawText: "", structuredJson: null })
    .where(eq(cvs.userId, userId));

  await db
    .update(jobDescriptions)
    .set({ deletedAt: now, rawText: "", structuredJson: null })
    .where(eq(jobDescriptions.userId, userId));

  // Keep aggregate analytics, but de-link from the user.
  await db
    .update(llmInvocations)
    .set({ userId: null })
    .where(eq(llmInvocations.userId, userId));
  await db.update(events).set({ userId: null }).where(eq(events.userId, userId));

  // Finally anonymise + lock the account (unique username preserved via id).
  await db
    .update(users)
    .set({
      deletedAt: now,
      username: `deleted-${userId.slice(0, 8)}`,
      passwordHash: "",
    })
    .where(eq(users.id, userId));
}

/** Nightly hard-delete: purge soft-deleted rows older than `days` (default 30). */
export async function hardDeleteExpired(days = 30): Promise<{
  sessions: number;
  cvs: number;
  jds: number;
  users: number;
}> {
  const db = getDb();
  const cutoff = sql`now() - (${days} || ' days')::interval`;

  const delSessions = await db
    .delete(sessions)
    .where(sql`${sessions.deletedAt} is not null and ${sessions.deletedAt} < ${cutoff}`)
    .returning({ id: sessions.id });
  const delCvs = await db
    .delete(cvs)
    .where(sql`${cvs.deletedAt} is not null and ${cvs.deletedAt} < ${cutoff}`)
    .returning({ id: cvs.id });
  const delJds = await db
    .delete(jobDescriptions)
    .where(
      sql`${jobDescriptions.deletedAt} is not null and ${jobDescriptions.deletedAt} < ${cutoff}`,
    )
    .returning({ id: jobDescriptions.id });
  const delUsers = await db
    .delete(users)
    .where(sql`${users.deletedAt} is not null and ${users.deletedAt} < ${cutoff}`)
    .returning({ id: users.id });

  return {
    sessions: delSessions.length,
    cvs: delCvs.length,
    jds: delJds.length,
    users: delUsers.length,
  };
}

/**
 * Retention sweep: soft-delete CVs/JDs older than `days` (default 90) that
 * aren't referenced by a session created within that window.
 */
export async function retentionSweep(days = 90): Promise<{
  cvs: number;
  jds: number;
}> {
  const db = getDb();
  const olderThan = sql`now() - (${days} || ' days')::interval`;
  const recent = sql`now() - (${days} || ' days')::interval`;

  const sweptCvs = await db
    .update(cvs)
    .set({ deletedAt: new Date() })
    .where(
      sql`${cvs.deletedAt} is null and ${cvs.createdAt} < ${olderThan} and ${cvs.id} not in (select cv_id from sessions where cv_id is not null and created_at > ${recent})`,
    )
    .returning({ id: cvs.id });

  const sweptJds = await db
    .update(jobDescriptions)
    .set({ deletedAt: new Date() })
    .where(
      sql`${jobDescriptions.deletedAt} is null and ${jobDescriptions.createdAt} < ${olderThan} and ${jobDescriptions.id} not in (select jd_id from sessions where jd_id is not null and created_at > ${recent})`,
    )
    .returning({ id: jobDescriptions.id });

  return { cvs: sweptCvs.length, jds: sweptJds.length };
}
