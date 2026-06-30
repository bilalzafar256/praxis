import { getDb } from "@/lib/db";
import { llmInvocations } from "@/lib/db/schema";

/** Record one LLM call in the cost/latency ledger (PRD logging section). */
export async function recordInvocation(input: {
  userId?: string | null;
  sessionId?: string | null;
  purpose: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  success: boolean;
  errorMessage?: string | null;
}): Promise<void> {
  const db = getDb();
  await db.insert(llmInvocations).values({
    userId: input.userId ?? null,
    sessionId: input.sessionId ?? null,
    purpose: input.purpose,
    model: input.model,
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    costUsd: input.costUsd.toFixed(6),
    latencyMs: input.latencyMs,
    success: input.success,
    errorMessage: input.errorMessage ?? null,
  });
}
