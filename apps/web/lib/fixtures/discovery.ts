// Synthetic daily observations at 00:00 UTC. No transactions or provider history.
export const samples = [
  { id: "native-sol", symbol: "SOL", name: "Solana", prices: [126,128,125,132,130,131,137,135,133,136,142,139,143,141,146] },
  { id: "btc", symbol: "BTC", name: "Bitcoin", prices: [91000,93000,92000,94100,92800,91900,92000,93600,92700,90500,91500,90200,89800,89100,89400] },
  { id: "eth", symbol: "ETH", name: "Ethereum", prices: [3240,3300,3280,3200,3260,3190,3310,3340,3220,3210,3310,3370,3340,3430,3410] },
  { id: "jup", symbol: "JUP", name: "Jupiter", prices: [0.51,0.53,0.49,0.52,0.56,0.54,0.51,0.54,0.58,null,0.52,0.51,0.53,0.50,0.49] },
  { id: "link", symbol: "LINK", name: "Chainlink", prices: [14,15,13,14,14.2,14.6,13.8,14.1,14.5,15,14.8,15.1,15.4,16,15.9] },
  { id: "rndr", symbol: "RENDER", name: "Render", prices: [4.1,4.2,4.4,4.6,4.2,4.1,4.4,4.3,4.1,4.2,4.1,4.2,4.1,4.0,4.1] },
  { id: "nvda-share", symbol: "NVDA", name: "NVIDIA share", prices: [] },
];
export type RangeDays = 7 | 14;
export function snapshot(asset: typeof samples[number], days: RangeDays) {
  const points = asset.prices.slice(-days - 1).map((usd, i) => ({
    day: 15 - days + i, usd,
  }));
  const first = points[0]?.usd;
  const last = points.at(-1)?.usd ?? null;
  const change = first && last !== null ? 100 * (last / first - 1) : null;
  return { ...asset, points, last, change, partial: points.some(p => p.usd === null) };
}
