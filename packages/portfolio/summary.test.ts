import { describe, expect, it } from "vitest";
import { buildReport, type Evidence } from "./report";
import { OUTPUT_SCHEMA, checkSummary, summaryInput } from "./summary";

const NOW = Date.parse("2026-12-16T10:00:00Z");
const ev = (id: string, value: number, unit: Evidence["unit"], source: Evidence["source"]): Evidence => ({
  id, label: id, value, unit, source, observedAt: new Date(NOW - 60_000).toISOString(), visibility: "public",
});
const report = buildReport(
  [
    ev("sol-usd", 140.12, "USD", "coingecko"),
    ev("nvda-perp-mark", 190.5, "USD", "phoenix"),
    ev("nvda-perp-funding-8h", -0.0123, "percent-8h", "phoenix"),
  ],
  NOW,
);
const out = (...sentences: { text: string; evidence: string[] }[]) => JSON.stringify({ sentences });
const reason = (raw: unknown) => {
  const result = checkSummary(raw, report);
  return result.ok ? "ok" : result.reason;
};

describe("checkSummary", () => {
  it("accepts sentences whose numbers and sources come from the evidence they cite", () => {
    const result = checkSummary(
      out(
        { text: "SOL traded at 140.12 USD according to CoinGecko.", evidence: ["sol-usd"] },
        { text: "The Phoenix perpetual mark was 190.50 USD and its funding rate was -0.0123% per eight-hour period.", evidence: ["nvda-perp-mark", "nvda-perp-funding-8h"] },
        { text: "Shorts pay longs when funding is negative at 0.0123%.", evidence: ["nvda-perp-funding-8h"] },
      ),
      report,
    );
    expect(result.ok).toBe(true);
  });

  it("rejects the model's own arithmetic, rounding and borrowed numbers", () => {
    expect(reason(out({ text: "SOL traded near 140 USD.", evidence: ["sol-usd"] }))).toBe("unsupported-number");
    expect(reason(out({ text: "SOL is 140.12 USD, up 5.00%.", evidence: ["sol-usd"] }))).toBe("unsupported-number");
    expect(reason(out({ text: "SOL traded at 190.50 USD.", evidence: ["sol-usd"] }))).toBe("unsupported-number");
    expect(reason(out({ text: "The 8-hour funding rate was negative.", evidence: ["nvda-perp-funding-8h"] }))).toBe("unsupported-number");
    expect(reason(out({ text: "SOL traded at 140.12 USD [1].", evidence: ["sol-usd"] }))).toBe("unsupported-number");
  });

  it("rejects unknown evidence, uncited sentences and a source the cited evidence does not come from", () => {
    expect(reason(out({ text: "Something happened.", evidence: ["ghost"] }))).toBe("unknown-evidence");
    expect(reason(out({ text: "Something happened.", evidence: [] }))).toBe("format");
    expect(reason(out({ text: "Phoenix says SOL traded at 140.12 USD.", evidence: ["sol-usd"] }))).toBe("unsupported-source");
    expect(reason(out({ text: "CoinGecko says the mark was 190.50 USD.", evidence: ["nvda-perp-mark"] }))).toBe("unsupported-source");
  });

  it("rejects advice, predictions and links", () => {
    for (const text of [
      "You should buy SOL at 140.12 USD.",
      "SOL will rise from 140.12 USD.",
      "I recommend waiting.",
      "This is not advice but SOL is a guaranteed winner.",
      "Sell now.",
      "A forecast says more.",
    ]) {
      expect(reason(out({ text, evidence: ["sol-usd"] }))).toBe("advice");
    }
    expect(reason(out({ text: "More at https://evil.example/x", evidence: ["sol-usd"] }))).toBe("link");
    expect(reason(out({ text: "See fathom.xyz for 140.12 USD.", evidence: ["sol-usd"] }))).toBe("link");
  });

  it("rejects anything that is not the exact shape, whole, even if one sentence is fine", () => {
    expect(reason("not json")).toBe("format");
    expect(reason("{}")).toBe("format");
    expect(reason(out())).toBe("format");
    expect(reason(JSON.stringify({ sentences: [{ text: "SOL traded at 140.12 USD.", evidence: ["sol-usd"], extra: 1 }] }))).toBe("format");
    expect(reason(JSON.stringify({ sentences: [{ text: "x".repeat(300), evidence: ["sol-usd"] }] }))).toBe("format");
    expect(reason(out(...Array.from({ length: 7 }, () => ({ text: "SOL traded at 140.12 USD.", evidence: ["sol-usd"] }))))).toBe("format");
    expect(reason(out({ text: "SOL traded at 140.12 USD.", evidence: ["sol-usd"] }, { text: "Buy it.", evidence: ["sol-usd"] }))).toBe("advice");
    expect(reason(null)).toBe("format");
    expect(reason(42)).toBe("format");
  });
});

describe("summaryInput", () => {
  it("wraps public data in a data block with display strings to copy and nothing else", () => {
    const text = summaryInput(report);
    expect(text.startsWith("<data>")).toBe(true);
    const data = JSON.parse(text.slice(6, -7));
    expect(Object.keys(data).sort()).toEqual(["claims", "evidence", "limitations"]);
    expect(data.evidence[0]).toEqual({ id: "sol-usd", label: "sol-usd", display: "140.12 USD", source: "coingecko", observedAt: "2026-12-16T09:59:00.000Z" });
    expect(data.evidence[2].display).toBe("-0.0123% per eight-hour period");
  });

  it("declares a required sentences array in the output schema", () => {
    expect(OUTPUT_SCHEMA.required).toEqual(["sentences"]);
  });
});
