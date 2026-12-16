import { expect, it } from "vitest";
import type { MarketRow } from "@fathom/markets/coingecko";
import { chartSummary, universe } from "./discovery";

const row = (id: string, over: Partial<MarketRow> = {}, change: Partial<MarketRow["change"]> = {}): MarketRow => ({
  id, symbol: id.toUpperCase(), name: id, image: null, price: 10, marketCap: 1000, volume24h: 1, rank: 1,
  change: { d1: 0, d7: 5, d14: 10, d30: 20, ...change }, updatedAt: null, ...over,
});

it("uses the selected range, sorts by market cap and merges duplicates", () => {
  const { assets } = universe([
    row("small", { marketCap: 10 }), row("big", { marketCap: 500 }), row("big", { marketCap: 500 }),
  ], 14);
  expect(assets.map((a) => [a.id, a.change])).toEqual([["big", 10], ["small", 10]]);
  expect(universe([row("a")], 7).assets[0].change).toBe(5);
});

it("hides stablecoins by symbol or by a peg that does not move, and counts them", () => {
  const { assets, hidden } = universe([
    row("tether", { symbol: "USDT", price: 1.0 }), row("usdc-like", { symbol: "XYZ", price: 0.999 }, { d7: 0.1, d14: 0.2 }),
    row("jup", { symbol: "JUP", price: 0.5 }), row("cheap-mover", { symbol: "MOV", price: 0.99 }, { d7: 9, d14: 12 }),
  ], 7);
  expect(assets.map((a) => a.id).sort()).toEqual(["cheap-mover", "jup"]);
  expect(hidden).toBe(2);
});

it("keeps assets without a price or change out of the heatmap weight but still lists them", () => {
  const { assets } = universe([row("nodata", { price: null, marketCap: null }, { d7: null })], 7);
  expect(assets[0]).toMatchObject({ id: "nodata", price: null, marketCap: null, change: null });
});

it("summarises a daily chart without inventing missing days", () => {
  const day = 86_400_000, t0 = Date.UTC(2026, 11, 2);
  const full = Array.from({ length: 8 }, (_, i) => ({ t: t0 + i * day, usd: 100 + i }));
  expect(chartSummary(full, 7)).toMatchObject({ first: 100, last: 107, partial: false });
  expect(chartSummary(full, 7).change).toBeCloseTo(7, 9);
  const gap = full.filter((_, i) => i !== 3);
  const s = chartSummary(gap, 7);
  expect(s.partial).toBe(true);
  expect(s.points).toHaveLength(7);
  expect(chartSummary([], 7)).toMatchObject({ first: null, last: null, change: null, partial: true });
});
