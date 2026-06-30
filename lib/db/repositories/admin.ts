import { count, desc, sql } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { events, llmInvocations, sessions } from "@/lib/db/schema";

/**
 * Aggregate queries for the /admin route. Read-only; gated on role=admin at the
 * page level. Event counts answer "what is the product doing"; llm_invocations
 * answers "what is it costing me" (PRD logging section).
 */

export interface AdminStats {
  eventCounts: { name: string; count: number }[];
  llm: {
    totalCalls: number;
    totalCostUsd: number;
    byPurpose: {
      purpose: string;
      calls: number;
      costUsd: number;
      avgLatencyMs: number;
    }[];
    byModel: { model: string; calls: number; costUsd: number }[];
    costByDay: { day: string; costUsd: number }[];
  };
  sessions: { total: number; completed: number };
}

export async function getAdminStats(): Promise<AdminStats> {
  const db = getDb();

  const [eventCounts, byPurpose, byModel, costByDay, sessionRows] =
    await Promise.all([
      db
        .select({ name: events.eventName, count: count() })
        .from(events)
        .groupBy(events.eventName)
        .orderBy(desc(count())),
      db
        .select({
          purpose: llmInvocations.purpose,
          calls: count(),
          costUsd: sql<string>`coalesce(sum(${llmInvocations.costUsd}), 0)`,
          avgLatencyMs: sql<string>`coalesce(avg(${llmInvocations.latencyMs}), 0)`,
        })
        .from(llmInvocations)
        .groupBy(llmInvocations.purpose)
        .orderBy(desc(sql`sum(${llmInvocations.costUsd})`)),
      db
        .select({
          model: llmInvocations.model,
          calls: count(),
          costUsd: sql<string>`coalesce(sum(${llmInvocations.costUsd}), 0)`,
        })
        .from(llmInvocations)
        .groupBy(llmInvocations.model),
      db
        .select({
          day: sql<string>`to_char(date_trunc('day', ${llmInvocations.createdAt}), 'YYYY-MM-DD')`,
          costUsd: sql<string>`coalesce(sum(${llmInvocations.costUsd}), 0)`,
        })
        .from(llmInvocations)
        .where(sql`${llmInvocations.createdAt} > now() - interval '14 days'`)
        .groupBy(sql`date_trunc('day', ${llmInvocations.createdAt})`)
        .orderBy(sql`date_trunc('day', ${llmInvocations.createdAt})`),
      db
        .select({
          total: count(),
          completed: sql<string>`count(*) filter (where ${sessions.status} = 'completed')`,
        })
        .from(sessions),
    ]);

  const totalCalls = byPurpose.reduce((s, r) => s + Number(r.calls), 0);
  const totalCostUsd = byPurpose.reduce((s, r) => s + Number(r.costUsd), 0);

  return {
    eventCounts: eventCounts.map((r) => ({
      name: r.name,
      count: Number(r.count),
    })),
    llm: {
      totalCalls,
      totalCostUsd,
      byPurpose: byPurpose.map((r) => ({
        purpose: r.purpose,
        calls: Number(r.calls),
        costUsd: Number(r.costUsd),
        avgLatencyMs: Math.round(Number(r.avgLatencyMs)),
      })),
      byModel: byModel.map((r) => ({
        model: r.model,
        calls: Number(r.calls),
        costUsd: Number(r.costUsd),
      })),
      costByDay: costByDay.map((r) => ({
        day: r.day,
        costUsd: Number(r.costUsd),
      })),
    },
    sessions: {
      total: Number(sessionRows[0]?.total ?? 0),
      completed: Number(sessionRows[0]?.completed ?? 0),
    },
  };
}
