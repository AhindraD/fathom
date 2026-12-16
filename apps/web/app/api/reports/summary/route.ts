import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { clientKey } from "@/lib/accounts";
import { geminiConfig, summarizeReport, type GeminiConfig } from "@/lib/gemini";
import { createLimiter, sameOrigin } from "@/lib/session";
import { createDailyCap, parseSummaryRequest } from "@/lib/summary-request";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" } as const;
const allow = createLimiter(5, 60_000);
const dailyCap = createDailyCap(Math.max(1, Number(process.env.SUMMARY_DAILY_CAP) || 200));

let config: GeminiConfig | null | undefined;
function current(): GeminiConfig | null {
  if (config === undefined) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (!process.env.GOOGLE_API_KEY && existsSync(file)) process.loadEnvFile(file);
    config = geminiConfig(process.env);
  }
  return config;
}

/** Whether summaries are offered here. It never reveals the key or the model. */
export async function GET() {
  return Response.json({ available: current() !== null }, { headers });
}

/** An optional plain-language summary of one public report. It is returned only if every sentence passes the evidence check. */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "content-type" }, { status: 415, headers });
  if (!sameOrigin(request.headers)) return Response.json({ error: "origin" }, { status: 403, headers });
  const settings = current();
  if (!settings) return Response.json({ error: "unconfigured" }, { status: 503, headers });
  if (!allow(clientKey(request))) return Response.json({ error: "limited" }, { status: 429, headers });
  const parsed = parseSummaryRequest(await request.text().catch(() => ""));
  if (!parsed.ok) return Response.json({ error: "invalid" }, { status: 400, headers });
  if (!dailyCap()) return Response.json({ error: "capped" }, { status: 429, headers });
  const outcome = await summarizeReport(parsed.report, settings);
  if (outcome.ok) return Response.json({ summary: outcome.summary, model: outcome.model }, { headers });
  if (outcome.reason === "unavailable" || outcome.reason === "blocked") return Response.json({ error: outcome.reason }, { status: 502, headers });
  return Response.json({ error: "rejected", reason: outcome.reason }, { status: 422, headers });
}
