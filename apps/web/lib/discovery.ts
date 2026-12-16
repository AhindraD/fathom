import type { ChartPoint, MarketRow } from "@fathom/markets/coingecko";

export type RangeDays = 7 | 14;
export type Asset = {
  id: string; symbol: string; name: string; image: string | null;
  price: number | null; marketCap: number | null; rank: number | null; change: number | null;
};

const stableSymbols = new Set([
  "USDT", "USDC", "USDS", "USDE", "USDG", "PYUSD", "FDUSD", "DAI", "TUSD", "USD1", "USDY", "USDD", "BUIDL", "EURC",
]);

/** A stablecoin by symbol, or a one-dollar asset that barely moved over the range. */
export function isStablecoin(r: MarketRow): boolean {
  if (stableSymbols.has(r.symbol)) return true;
  const pegged = r.price !== null && r.price > 0.97 && r.price < 1.03;
  const still = Math.abs(r.change.d7 ?? 99) < 1 && Math.abs(r.change.d14 ?? 99) < 1.5;
  return pegged && still;
}

/** Heatmap and table universe for one range: stablecoins hidden, duplicates merged, largest first. */
export function universe(rows: MarketRow[], days: RangeDays) {
  const seen = new Map<string, MarketRow>();
  for (const r of rows) if (!seen.has(r.id)) seen.set(r.id, r);
  let hidden = 0;
  const assets: Asset[] = [];
  for (const r of seen.values()) {
    if (isStablecoin(r)) { hidden++; continue; }
    assets.push({
      id: r.id, symbol: r.symbol, name: r.name, image: r.image, price: r.price, marketCap: r.marketCap,
      rank: r.rank, change: days === 7 ? r.change.d7 : r.change.d14,
    });
  }
  assets.sort((a, b) => (b.marketCap ?? -1) - (a.marketCap ?? -1));
  return { assets, hidden };
}

/** Return compares the first and last observation. A missing day marks the series partial. */
export function chartSummary(points: ChartPoint[], days: RangeDays) {
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const first = sorted[0]?.usd ?? null;
  const last = sorted.at(-1)?.usd ?? null;
  const change = first && last !== null ? 100 * (last / first - 1) : null;
  return { points: sorted, first, last, change, partial: sorted.length < days + 1 };
}
