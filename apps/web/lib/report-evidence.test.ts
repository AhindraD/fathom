import { describe, expect, it } from "vitest";
import { buildReport, verifyReport } from "@fathom/portfolio/report";
import { evidenceFrom } from "./report-evidence";

const NOW = Date.parse("2026-12-16T10:00:00Z");
const at = (agoMs: number) => new Date(NOW - agoMs).toISOString();
const sol = (over: Record<string, unknown> = {}) => ({ observation: { value: "140.1", observedAt: at(30_000), quality: "fresh", ...over } });
const perp = (health = "fresh") => ({ health: { status: health }, market: { markPrice: 190.5, statsAt: at(20_000) }, funding: { eightHourPct: 0.002 } });
const nvidia = (over: Record<string, unknown> = {}) => ({
  tracker: { price: 191.2, observedAt: at(120_000) },
  reference: { price: 190, observedAt: at(60_000), quality: "fresh" },
  comparison: { basis: "premium-discount", percent: 0.63, ageMs: 60_000, perShare: 1.2 },
  ...over,
});

describe("evidenceFrom", () => {
  it("builds dated public evidence from the three read endpoints and the report verifies", () => {
    const evidence = evidenceFrom(sol(), perp(), nvidia());
    expect(evidence.map((e) => e.id)).toEqual(["sol-usd", "nvda-perp-mark", "nvda-perp-funding-8h", "nvdax-price", "nvda-share-price", "nvdax-vs-share"]);
    expect(evidence.every((e) => e.visibility === "public")).toBe(true);
    expect(evidence.find((e) => e.id === "nvdax-vs-share")).toMatchObject({ source: "fathom", observedAt: at(120_000), value: 0.63 });
    expect(verifyReport(buildReport(evidence, NOW))).toEqual({ ok: true });
  });

  it("leaves out stale, withheld and malformed inputs instead of guessing", () => {
    expect(evidenceFrom(sol({ quality: "stale" }), perp("gap"), null)).toEqual([]);
    expect(evidenceFrom(null, null, undefined)).toEqual([]);
    const withheld = evidenceFrom(null, null, nvidia({ comparison: { reason: "unaligned" } }));
    expect(withheld.map((e) => e.id)).toEqual(["nvdax-price"]);
    const staleShare = evidenceFrom(null, null, nvidia({ reference: { price: 190, observedAt: at(60_000), quality: "stale" } }));
    expect(staleShare.map((e) => e.id)).toEqual(["nvdax-price"]);
    expect(evidenceFrom(null, null, nvidia({ tracker: { price: -1, observedAt: at(1000) } }))).toEqual([]);
    expect(evidenceFrom(null, null, nvidia({ tracker: { price: 191, observedAt: "not a date" } }))).toEqual([]);
    expect(evidenceFrom(null, null, nvidia({ reference: { price: "190", observedAt: at(1000), quality: "fresh" } })).map((e) => e.id)).toEqual(["nvdax-price"]);
  });
});
