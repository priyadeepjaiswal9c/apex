import { z } from "zod";

/**
 * Minimal Gemini REST client for structured JSON output.
 * Used as the fallback provider when ANTHROPIC_API_KEY is absent —
 * same tiering idea: flash for extraction, flash (or better, via env) for tailoring.
 */

export const GEMINI_EXTRACT_MODEL =
  process.env.APEX_GEMINI_EXTRACT_MODEL ?? "gemini-flash-latest";
export const GEMINI_TAILOR_MODEL =
  process.env.APEX_GEMINI_TAILOR_MODEL ?? "gemini-flash-latest";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  error?: { message?: string };
}

const RETRYABLE = new Set([429, 500, 503, 529]);

async function callGemini(
  model: string,
  system: string,
  user: string,
  jsonSchema: unknown,
  attempt = 0,
): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-goog-api-key": process.env.GEMINI_API_KEY!,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: "application/json",
          ...(jsonSchema ? { responseJsonSchema: jsonSchema } : {}),
          maxOutputTokens: 16384,
        },
      }),
      signal: AbortSignal.timeout(180_000),
    },
  );
  const body = (await res.json()) as GeminiResponse;
  if (!res.ok) {
    if (RETRYABLE.has(res.status) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt + Math.random() * 1000));
      return callGemini(model, system, user, jsonSchema, attempt + 1);
    }
    throw new Error(`Gemini ${model} error ${res.status}: ${body.error?.message ?? "unknown"}`);
  }
  const text = body.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("");
  if (!text) {
    throw new Error(
      `Gemini ${model} returned no text (finishReason: ${body.candidates?.[0]?.finishReason ?? "none"})`,
    );
  }
  return text;
}

/** Structured generation with schema enforcement + one self-repair retry. */
export async function geminiStructured<S extends z.ZodType>(
  model: string,
  system: string,
  user: string,
  schema: S,
): Promise<z.infer<S>> {
  const jsonSchema = z.toJSONSchema(schema);
  let raw: string;
  try {
    raw = await callGemini(model, system, user, jsonSchema);
  } catch (error) {
    // some models reject responseJsonSchema — retry with JSON mime + schema in prompt
    if (error instanceof Error && /responseJsonSchema|INVALID_ARGUMENT/i.test(error.message)) {
      raw = await callGemini(
        model,
        `${system}\n\nRespond ONLY with JSON matching this JSON Schema:\n${JSON.stringify(jsonSchema)}`,
        user,
        null,
      );
    } else {
      throw error;
    }
  }

  const attempt = (text: string) => schema.parse(JSON.parse(text));
  try {
    return attempt(raw);
  } catch (firstError) {
    const repaired = await callGemini(
      model,
      `${system}\n\nYour previous output failed validation: ${
        firstError instanceof Error ? firstError.message.slice(0, 500) : "invalid"
      }\nRespond ONLY with corrected JSON matching this JSON Schema:\n${JSON.stringify(jsonSchema)}`,
      user,
      null,
    );
    return attempt(repaired);
  }
}
