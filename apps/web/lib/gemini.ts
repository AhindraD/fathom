import { INSTRUCTIONS, OUTPUT_SCHEMA, checkSummary, summaryInput, type Rejection, type Summary } from "@fathom/portfolio/summary";
import type { Report } from "@fathom/portfolio/report";

/** Chosen from a live probe: gemini-3.7-flash returned 503 "high demand" on most calls and gemini-2.5-flash is closed to new users. */
export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_BASE = "https://generativelanguage.googleapis.com";
const TIMEOUT_MS = 25_000;
const MAX_OUTPUT_TOKENS = 2_000;

export type GeminiConfig = { apiKey: string; model: string; base: string };

/** Configuration from the environment. The key never leaves the server and a test hook can point the base URL at a loopback stub. */
export function geminiConfig(env: Record<string, string | undefined>): GeminiConfig | null {
  const apiKey = env.GOOGLE_API_KEY?.trim();
  if (!apiKey) return null;
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  if (!/^[a-z0-9][a-z0-9.-]{1,60}$/.test(model)) return null;
  const base = env.FATHOM_TEST_GEMINI_BASE?.trim() || DEFAULT_BASE;
  return { apiKey, model, base };
}

export type Outcome =
  | { ok: true; summary: Summary; model: string }
  | { ok: false; reason: Rejection }
  | { ok: false; reason: "unavailable" | "blocked" };

const obj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null);

/**
 * Asks the model for a summary of a public report and returns it only if it passes `checkSummary`.
 * One attempt, bounded time. Every failure is a category, never the provider's text, which could echo the prompt.
 */
export async function summarizeReport(report: Report, config: GeminiConfig, transport: typeof fetch = fetch): Promise<Outcome> {
  let response: Response;
  try {
    response = await transport(`${config.base}/v1beta/models/${config.model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
        contents: [{ role: "user", parts: [{ text: summaryInput(report) }] }],
        generationConfig: { temperature: 0, maxOutputTokens: MAX_OUTPUT_TOKENS, responseMimeType: "application/json", responseSchema: OUTPUT_SCHEMA },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (!response.ok) return { ok: false, reason: "unavailable" };
  const body = obj(await response.json().catch(() => null));
  if (obj(body?.promptFeedback)?.blockReason) return { ok: false, reason: "blocked" };
  const candidate = obj(Array.isArray(body?.candidates) ? body.candidates[0] : null);
  if (candidate?.finishReason !== "STOP") return { ok: false, reason: "unavailable" };
  const parts = obj(candidate.content)?.parts;
  const text = Array.isArray(parts)
    ? parts.map((p) => (obj(p)?.thought === true ? "" : typeof obj(p)?.text === "string" ? (obj(p)!.text as string) : "")).join("")
    : "";
  const checked = checkSummary(text, report);
  return checked.ok ? { ok: true, summary: checked.summary, model: config.model } : { ok: false, reason: checked.reason };
}
