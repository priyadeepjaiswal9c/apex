import Anthropic from "@anthropic-ai/sdk";

/**
 * Tiered model use per the APEX doctrine: cheap model for extraction/matching,
 * strong model for tailoring. Both overridable via env.
 */
export const EXTRACT_MODEL = process.env.APEX_EXTRACT_MODEL ?? "claude-haiku-4-5";
export const TAILOR_MODEL = process.env.APEX_TAILOR_MODEL ?? "claude-opus-4-8";

let client: Anthropic | null = null;

export function isAnthropicConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function isLlmConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY);
}

export class LlmNotConfiguredError extends Error {
  constructor() {
    super(
      "No LLM key configured. Add ANTHROPIC_API_KEY (preferred) or GEMINI_API_KEY to apex/.env to enable posting extraction and résumé tailoring.",
    );
    this.name = "LlmNotConfiguredError";
  }
}

export function getAnthropic(): Anthropic {
  if (!isAnthropicConfigured()) throw new LlmNotConfiguredError();
  client ??= new Anthropic();
  return client;
}
