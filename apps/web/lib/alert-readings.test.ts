import { describe, expect, it } from "vitest";
import { readingsFrom } from "./alert-readings";

const sol = (over: Record<string, unknown> = {}) => ({ observation: { value: "151.2", observedAt: "2026-12-16T10:00:00.000Z", quality: "fresh", ...over } });
const perp = (health = "fresh") => ({
  health: { status: health },
  market: { markPrice: 190.5, statsAt: "2026-12-16T10:00:05.000Z" },
  funding: { eightHourPct: 0.0021 },
});

describe("readingsFrom", () => {
  it("maps SOL and both perpetual metrics with their own observation times", () => {
    expect(readingsFrom(sol(), perp())).toEqual([
      { metric: "sol-usd", value: 151.2, observedAt: "2026-12-16T10:00:00.000Z", source: "coingecko" },
      { metric: "nvda-perp-mark", value: 190.5, observedAt: "2026-12-16T10:00:05.000Z", source: "phoenix" },
      { metric: "nvda-perp-funding-8h", value: 0.0021, observedAt: "2026-12-16T10:00:05.000Z", source: "phoenix" },
    ]);
  });

  it("leaves out stale, gapped, missing and malformed inputs", () => {
    expect(readingsFrom(sol({ quality: "stale" }), perp("stale"))).toEqual([]);
    expect(readingsFrom(sol(), perp("gap")).map((r) => r.metric)).toEqual(["sol-usd"]);
    expect(readingsFrom({ observation: null, reason: "unconfigured" }, null)).toEqual([]);
    expect(readingsFrom(sol({ value: "abc" }), { health: { status: "fresh" }, market: { markPrice: "x", statsAt: "t" }, funding: {} })).toEqual([]);
    expect(readingsFrom(undefined, "nope")).toEqual([]);
  });
});
