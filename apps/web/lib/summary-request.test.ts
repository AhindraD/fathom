import { describe, expect, it } from "vitest";
import { buildReport, type Evidence } from "@fathom/portfolio/report";
import { MAX_BODY_CHARS, createDailyCap, parseSummaryRequest } from "./summary-request";

const NOW = Date.parse("2026-12-16T10:00:00Z");
const ev = (id: string, value: number, visibility: Evidence["visibility"] = "public"): Evidence => ({
  id, label: id, value, unit: "USD", source: "coingecko", observedAt: new Date(NOW - 30_000).toISOString(), visibility,
});
const report = buildReport([ev("sol-usd", 140.12)], NOW);
const send = (r: unknown) => parseSummaryRequest(JSON.stringify({ report: r }));

describe("parseSummaryRequest", () => {
  it("accepts a verified report", () => {
    const result = send(report);
    expect(result.ok && result.report.claims).toHaveLength(1);
  });

  it("refuses malformed, oversized, empty and forged reports", () => {
    expect(parseSummaryRequest("not json").ok).toBe(false);
    expect(parseSummaryRequest("null").ok).toBe(false);
    expect(parseSummaryRequest(JSON.stringify({ report: { ...report, extra: 1 } })).ok).toBe(false);
    expect(parseSummaryRequest(" ".repeat(MAX_BODY_CHARS + 1)).ok).toBe(false);
    expect(send(buildReport([], NOW)).ok).toBe(false);
    const forged = JSON.parse(JSON.stringify(report));
    forged.claims[0].text = "SOL traded at 999.00 USD.";
    expect(send(forged).ok).toBe(false);
  });

  it("reduces the report to its public copy before it can reach a model", () => {
    const mixed = JSON.parse(JSON.stringify(report));
    mixed.evidence.push(ev("wallet-sol", 12.5, "private"));
    mixed.claims.push({ id: "holding", text: "Your wallet holds 12.50 USD of SOL.", evidence: ["wallet-sol", "sol-usd"] });
    const result = send(mixed);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(JSON.stringify(result.report)).not.toContain("wallet-sol");
      expect(JSON.stringify(result.report)).not.toContain("12.50");
    }
  });
});

describe("createDailyCap", () => {
  it("allows the ceiling, refuses beyond it and resets on the next UTC day", () => {
    let now = Date.parse("2026-12-16T23:59:00Z");
    const allow = createDailyCap(2, () => now);
    expect([allow(), allow(), allow()]).toEqual([true, true, false]);
    now = Date.parse("2026-12-17T00:00:01Z");
    expect(allow()).toBe(true);
  });
});
