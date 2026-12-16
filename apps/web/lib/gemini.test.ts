import { describe, expect, it } from "vitest";
import { buildReport } from "@fathom/portfolio/report";
import { DEFAULT_MODEL, geminiConfig, summarizeReport } from "./gemini";

const NOW = Date.parse("2026-12-16T10:00:00Z");
const report = buildReport(
  [{ id: "sol-usd", label: "SOL / USD", value: 140.12, unit: "USD", source: "coingecko", observedAt: new Date(NOW - 30_000).toISOString(), visibility: "public" }],
  NOW,
);
const KEY = "AIza-test-key-not-real-0123456789";
const config = { apiKey: KEY, model: "gemini-test", base: "https://gemini.example" };
const good = JSON.stringify({ sentences: [{ text: "SOL traded at 140.12 USD according to CoinGecko.", evidence: ["sol-usd"] }] });
const reply = (text: string, over: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] }, ...over }] }), { status: 200 });

describe("geminiConfig", () => {
  it("needs a key, defaults the model and refuses an unsafe model name", () => {
    expect(geminiConfig({})).toBeNull();
    expect(geminiConfig({ GOOGLE_API_KEY: "  " })).toBeNull();
    expect(geminiConfig({ GOOGLE_API_KEY: KEY })).toEqual({ apiKey: KEY, model: DEFAULT_MODEL, base: "https://generativelanguage.googleapis.com" });
    expect(geminiConfig({ GOOGLE_API_KEY: KEY, GEMINI_MODEL: "gemini-x.1" })?.model).toBe("gemini-x.1");
    expect(geminiConfig({ GOOGLE_API_KEY: KEY, GEMINI_MODEL: "../v1/evil" })).toBeNull();
    expect(geminiConfig({ GOOGLE_API_KEY: KEY, FATHOM_TEST_GEMINI_BASE: "http://127.0.0.1:9" })?.base).toBe("http://127.0.0.1:9");
  });
});

describe("summarizeReport", () => {
  it("sends the key in a header only, with the public data and a structured schema, and returns a checked summary", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const outcome = await summarizeReport(report, config, (async (url: string, init: RequestInit) => (seen.push({ url, init }), reply(good))) as unknown as typeof fetch);
    expect(outcome).toEqual({ ok: true, model: "gemini-test", summary: JSON.parse(good) });
    expect(seen[0].url).toBe("https://gemini.example/v1beta/models/gemini-test:generateContent");
    expect(seen[0].url).not.toContain(KEY);
    const headers = seen[0].init.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe(KEY);
    const body = String(seen[0].init.body);
    expect(body).not.toContain(KEY);
    const parsed = JSON.parse(body);
    expect(parsed.contents[0].parts[0].text).toContain("<data>");
    expect(parsed.generationConfig).toMatchObject({ temperature: 0, responseMimeType: "application/json" });
    expect(parsed.generationConfig.responseSchema.required).toEqual(["sentences"]);
  });

  it("ignores thought parts and joins text parts", async () => {
    const half = good.length >> 1;
    const parts = [{ text: "thinking about 999.99", thought: true }, { text: good.slice(0, half) }, { text: good.slice(half) }];
    const transport = (async () => new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts } }] }))) as unknown as typeof fetch;
    expect((await summarizeReport(report, config, transport)).ok).toBe(true);
  });

  it("discards output that does not match the evidence and reports only a category", async () => {
    const bad = JSON.stringify({ sentences: [{ text: "SOL traded at 150.00 USD.", evidence: ["sol-usd"] }] });
    expect(await summarizeReport(report, config, (async () => reply(bad)) as unknown as typeof fetch)).toEqual({ ok: false, reason: "unsupported-number" });
    expect(await summarizeReport(report, config, (async () => reply("sure, here you go")) as unknown as typeof fetch)).toEqual({ ok: false, reason: "format" });
  });

  it("treats provider failures, blocks, truncation and network errors as unavailable without leaking their text", async () => {
    const t = (fn: () => Promise<Response>) => fn as unknown as typeof fetch;
    expect(await summarizeReport(report, config, t(async () => new Response(`bad key ${KEY}`, { status: 400 })))).toEqual({ ok: false, reason: "unavailable" });
    expect(await summarizeReport(report, config, t(async () => new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }))))).toEqual({ ok: false, reason: "blocked" });
    expect(await summarizeReport(report, config, t(async () => reply(good, { finishReason: "MAX_TOKENS" })))).toEqual({ ok: false, reason: "unavailable" });
    expect(await summarizeReport(report, config, t(async () => new Response("not json")))).toEqual({ ok: false, reason: "unavailable" });
    expect(await summarizeReport(report, config, t(async () => { throw new Error("socket " + KEY); }))).toEqual({ ok: false, reason: "unavailable" });
  });
});
