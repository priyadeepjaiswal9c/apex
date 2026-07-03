import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import {
  EXTRACT_MODEL,
  TAILOR_MODEL,
  getAnthropic,
  isAnthropicConfigured,
  isLlmConfigured,
  LlmNotConfiguredError,
} from "./client";
import { GEMINI_EXTRACT_MODEL, GEMINI_TAILOR_MODEL, geminiStructured } from "./gemini";

/**
 * Provider-agnostic structured completion. Tier "cheap" = extraction/fills,
 * "strong" = tailoring/letters — per the APEX tiered-LLM doctrine.
 * Anthropic preferred; Gemini fallback.
 */
export async function structuredCompletion<S extends z.ZodType>(
  tier: "cheap" | "strong",
  system: string,
  user: string,
  schema: S,
): Promise<z.infer<S>> {
  if (!isLlmConfigured()) throw new LlmNotConfiguredError();

  if (!isAnthropicConfigured()) {
    const model = tier === "cheap" ? GEMINI_EXTRACT_MODEL : GEMINI_TAILOR_MODEL;
    return geminiStructured(model, system, user, schema);
  }

  const client = getAnthropic();
  const response = await client.messages.parse({
    model: tier === "cheap" ? EXTRACT_MODEL : TAILOR_MODEL,
    max_tokens: tier === "cheap" ? 4096 : 16000,
    ...(tier === "strong" ? { thinking: { type: "adaptive" as const } } : {}),
    system,
    messages: [{ role: "user", content: user }],
    output_config: { format: zodOutputFormat(schema) },
  });
  if (!response.parsed_output) throw new Error("Model returned no parseable output");
  return response.parsed_output as z.infer<S>;
}
