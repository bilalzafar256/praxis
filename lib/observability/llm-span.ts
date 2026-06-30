import { SpanStatusCode, trace } from "@opentelemetry/api";

/**
 * Wraps an LLM call in an OpenTelemetry span recording the attributes the PRD
 * calls for (model, purpose, tokens, cost, latency, prompt template version).
 * Used from Phase 1 onward; defined here so the tracing contract is fixed early.
 */
export interface LLMSpanInfo {
  model: string;
  purpose: string;
  promptTemplateVersion?: string;
}

export interface LLMUsage {
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
}

const tracer = trace.getTracer("praxis.llm");

export async function withLLMSpan<T extends LLMUsage>(
  info: LLMSpanInfo,
  fn: () => Promise<T>,
): Promise<T> {
  return tracer.startActiveSpan(`llm.${info.purpose}`, async (span) => {
    const start = performance.now();
    span.setAttribute("llm.model", info.model);
    span.setAttribute("llm.purpose", info.purpose);
    if (info.promptTemplateVersion) {
      span.setAttribute("llm.prompt_template_version", info.promptTemplateVersion);
    }
    try {
      const result = await fn();
      span.setAttribute("llm.input_tokens", result.inputTokens ?? 0);
      span.setAttribute("llm.output_tokens", result.outputTokens ?? 0);
      span.setAttribute("llm.cost_usd", result.costUsd ?? 0);
      span.setAttribute("llm.latency_ms", Math.round(performance.now() - start));
      return result;
    } catch (err) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      span.recordException(err as Error);
      throw err;
    } finally {
      span.end();
    }
  });
}
