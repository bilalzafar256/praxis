import { generateObject } from "ai";
import type { z } from "zod";

import { recordInvocation } from "@/lib/db/repositories/llm-invocations";
import { logger } from "@/lib/observability/logger";
import { withLLMSpan } from "@/lib/observability/llm-span";

import { estimateCostUsd, modelFor, PRACTICE_MODEL } from "./provider";

const log = logger.child("ai");

export interface GenerateStructuredOptions<T> {
  /** Tracing/ledger label, e.g. question_planning, rubric_evaluation. */
  purpose: string;
  schema: z.ZodType<T>;
  prompt: string;
  system?: string;
  userId?: string | null;
  sessionId?: string | null;
  /** Override the model (e.g. the fast classifier). Defaults to PRACTICE_MODEL. */
  model?: string;
}

/**
 * Run one structured (schema-validated) Claude call. Records the call in the
 * llm_invocations ledger (tokens, cost, latency, success), wraps it in an OTel
 * span, and returns the validated object. Errors are logged + recorded, then
 * re-thrown so the caller decides how to recover.
 */
export async function generateStructured<T>(
  options: GenerateStructuredOptions<T>,
): Promise<T> {
  const model = options.model ?? PRACTICE_MODEL;
  const start = performance.now();
  try {
    const result = await withLLMSpan(
      { model, purpose: options.purpose },
      async () => {
        const { object, usage } = await generateObject({
          model: modelFor(model),
          schema: options.schema,
          system: options.system,
          prompt: options.prompt,
        });
        const inputTokens = usage.inputTokens ?? 0;
        const outputTokens = usage.outputTokens ?? 0;
        return {
          object,
          inputTokens,
          outputTokens,
          costUsd: estimateCostUsd(model, inputTokens, outputTokens),
        };
      },
    );

    const latencyMs = Math.round(performance.now() - start);
    await recordInvocation({
      userId: options.userId,
      sessionId: options.sessionId,
      purpose: options.purpose,
      model: model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      costUsd: result.costUsd,
      latencyMs,
      success: true,
    });
    log.info("LLM call complete", {
      purpose: options.purpose,
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
      cost_usd: result.costUsd,
      latency_ms: latencyMs,
    });

    return result.object;
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    log.error("LLM call failed", err, { purpose: options.purpose });
    await recordInvocation({
      userId: options.userId,
      sessionId: options.sessionId,
      purpose: options.purpose,
      model: model,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      latencyMs,
      success: false,
      errorMessage: err instanceof Error ? err.message : String(err),
    }).catch(() => {});
    throw err;
  }
}
