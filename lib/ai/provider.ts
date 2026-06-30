import { anthropic } from "@ai-sdk/anthropic";

/**
 * Anthropic is the only model provider for V1 (PRD). Centralised here so the
 * model and pricing live in one place — swapping models or comparing providers
 * later is a single-file change.
 *
 * Default to the latest, most capable Claude model. Phase 3's fast classifier
 * will introduce Haiku as a second, cheaper model id.
 */
export const PRACTICE_MODEL = "claude-opus-4-8";
/** Fast, cheap model for the Phase 3 answer classifier. */
export const CLASSIFIER_MODEL = "claude-haiku-4-5";

export function practiceModel() {
  // Reads ANTHROPIC_API_KEY from the environment.
  return anthropic(PRACTICE_MODEL);
}

export function modelFor(id: string) {
  return anthropic(id);
}

/** USD per token, by model. Source: Anthropic pricing ($ per 1M tokens). */
const PRICING: Record<string, { input: number; output: number }> = {
  "claude-opus-4-8": { input: 5 / 1_000_000, output: 25 / 1_000_000 },
  "claude-haiku-4-5": { input: 1 / 1_000_000, output: 5 / 1_000_000 },
};

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const rate = PRICING[model];
  if (!rate) return 0;
  return inputTokens * rate.input + outputTokens * rate.output;
}
