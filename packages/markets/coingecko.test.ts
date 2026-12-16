import { expect, it, vi } from "vitest";
import { CoinGeckoError, configuredCoinGecko, createCoinGecko } from "./coingecko";

const epoch = Date.UTC(2026, 11, 16, 3);
const key = "test-key-1234567890";
const row = (id: string, over: Record<string, unknown> = {}) => ({
  id, symbol: id.slice(0, 3), name: id.toUpperCase(), image: "https://img/x.png",
  current_price: 10, market_cap: 1000, total_volume: 50, market_cap_rank: 5,
  price_change_percentage_24h_in_currency: 1.5, price_change_percentage_7d_in_currency: 4.25,
  price_change_percentage_14d_in_currency: -2, price_change_percentage_30d_in_currency: null,
  last_updated: "2026-12-16T02:59:00.000Z", ...over,
});
function setup(respond: (url: string) => Response | Promise<Response>, plan: "demo" | "analyst" = "analyst") {
  let t = epoch;
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const transport = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), headers: init?.headers as Record<string, string> });
    return respond(String(input));
  }) as unknown as typeof fetch;
  const cg = createCoinGecko({ plan, apiKey: key, transport, now: () => t });
  return { cg, calls, tick: (ms: number) => (t += ms), transport };
}
const json = (v: unknown, init?: ResponseInit) => Response.json(v, init);

it("reads markets with the plan host, header and normalized change fields", async () => {
  const { cg, calls } = setup(() => json([row("solana"), row("jupiter-exchange-solana", { current_price: null })]));
  const rows = await cg.markets({ category: "solana-ecosystem", perPage: 2 });
  expect(rows).toEqual([
    expect.objectContaining({ id: "solana", price: 10, marketCap: 1000, volume24h: 50, rank: 5,
      change: { d1: 1.5, d7: 4.25, d14: -2, d30: null } }),
    expect.objectContaining({ id: "jupiter-exchange-solana", price: null }),
  ]);
  const { url, headers } = calls[0];
  expect(url).toMatch(/^https:\/\/pro-api\.coingecko\.com\/api\/v3\/coins\/markets\?/);
  expect(url).toContain("category=solana-ecosystem");
  expect(url).toContain("price_change_percentage=24h%2C7d%2C14d%2C30d");
  expect(headers["x-cg-pro-api-key"]).toBe(key);
});

it("uses the demo host and header for demo keys", async () => {
  const { cg, calls } = setup(() => json([row("solana")]), "demo");
  await cg.markets({ ids: ["solana"] });
  expect(calls[0].url).toMatch(/^https:\/\/api\.coingecko\.com\//);
  expect(calls[0].headers["x-cg-demo-api-key"]).toBe(key);
});

it("caches identical requests and refetches after the ttl", async () => {
  const { cg, calls, tick } = setup(() => json([row("solana")]));
  await cg.markets({ ids: ["solana"] });
  await cg.markets({ ids: ["solana"] });
  expect(calls).toHaveLength(1);
  tick(61_000);
  await cg.markets({ ids: ["solana"] });
  expect(calls).toHaveLength(2);
});

it("deduplicates concurrent identical requests", async () => {
  const { cg, calls } = setup(() => json([row("solana")]));
  await Promise.all([cg.markets({ ids: ["solana"] }), cg.markets({ ids: ["solana"] })]);
  expect(calls).toHaveLength(1);
});

it("returns daily chart points and keeps provider gaps as missing days", async () => {
  const day = 86_400_000;
  const start = Date.UTC(2026, 11, 2);
  const { cg } = setup(() => json({
    prices: [[start, 100], [start + day, 101], [start + 3 * day, 103]],
    market_caps: [], total_volumes: [],
  }));
  const chart = await cg.chart("solana", 14);
  expect(chart.points.map((p) => p.usd)).toEqual([100, 101, 103]);
  expect(chart.points[2].t - chart.points[1].t).toBe(2 * day);
});

it("maps failures to safe categories without leaking the key or url", async () => {
  const limited = setup(() => json({}, { status: 429, headers: { "retry-after": "30" } }));
  await expect(limited.cg.markets({ ids: ["a"] })).rejects.toMatchObject({ reason: "limited" });
  // cooldown: no network until retry-after has passed
  await expect(limited.cg.markets({ ids: ["a"] })).rejects.toMatchObject({ reason: "limited" });
  expect(limited.calls).toHaveLength(1);
  limited.tick(31_000);
  await expect(limited.cg.markets({ ids: ["a"] })).rejects.toBeInstanceOf(CoinGeckoError);
  expect(limited.calls).toHaveLength(2);

  const invalid = setup(() => json([{ id: "x" }]));
  await expect(invalid.cg.markets({ ids: ["x"] })).rejects.toMatchObject({ reason: "invalid" });

  const down = setup(() => { throw new Error(`boom ${key} https://pro-api.coingecko.com`); });
  const error = await down.cg.markets({ ids: ["x"] }).catch((e) => e);
  expect(error.reason).toBe("unavailable");
  expect(String(error.message)).not.toContain(key);
});

it("reads contract addresses per chain and caches them for an hour", async () => {
  const { cg, calls, tick } = setup(() => json({ id: "nvidia-xstock", platforms: { solana: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", ethereum: "0xabc", empty: "" } }));
  expect(await cg.platforms("nvidia-xstock")).toEqual({ solana: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", ethereum: "0xabc" });
  expect(calls[0].url).toContain("/coins/nvidia-xstock?");
  expect(calls[0].url).toContain("market_data=false");
  tick(30 * 60_000);
  await cg.platforms("nvidia-xstock");
  expect(calls).toHaveLength(1);
  await expect(cg.platforms("bad id")).rejects.toMatchObject({ reason: "invalid" });
});

const pool = (address: string, over: Record<string, unknown> = {}) => ({
  id: `solana_${address}`, type: "pool",
  attributes: {
    address, name: "TWO / SOL", base_token_price_usd: "0.0044", pool_created_at: "2026-12-09T12:10:13Z",
    market_cap_usd: null, fdv_usd: "4239528.5", reserve_in_usd: "187073.3",
    price_change_percentage: { h1: "-12.5", h24: "49.595" }, volume_usd: { h24: "2834348.4" },
    transactions: { h24: { buys: 22031, sells: 18482 } }, ...over,
  },
  relationships: { base_token: { data: { id: `solana_tok${address}` } }, dex: { data: { id: "pumpswap" } } },
});
const token = (address: string) => ({ id: `solana_tok${address}`, type: "token", attributes: { address: `tok${address}`, name: "TwoStrangers", symbol: "TWO", image_url: "https://img/t.png" } });

it("normalizes trending onchain pools, parsing string numbers and joining the base token", async () => {
  const { cg, calls } = setup(() => json({ data: [pool("A"), pool("B", { base_token_price_usd: null, reserve_in_usd: "oops" })], included: [token("A")] }));
  const pools = await cg.trendingPools("solana");
  expect(calls[0].url).toContain("/onchain/networks/solana/trending_pools?");
  expect(calls[0].url).toContain("include=base_token");
  expect(pools[0]).toEqual({
    address: "A", name: "TWO / SOL", symbol: "TWO", tokenName: "TwoStrangers", tokenAddress: "tokA", image: "https://img/t.png",
    dex: "pumpswap", price: 0.0044, change1h: -12.5, change24h: 49.595, volume24h: 2834348.4, liquidity: 187073.3,
    valuation: 4239528.5, valuationKind: "fdv", createdAt: "2026-12-09T12:10:13Z", buys24h: 22031, sells24h: 18482,
  });
  expect(pools[1]).toMatchObject({ price: null, liquidity: null, symbol: null, tokenAddress: null });
});

it("rejects unknown networks and malformed pool payloads", async () => {
  const { cg, calls } = setup(() => json({ nope: true }));
  await expect(cg.trendingPools("../solana")).rejects.toMatchObject({ reason: "invalid" });
  expect(calls).toHaveLength(0);
  await expect(cg.trendingPools("solana")).rejects.toMatchObject({ reason: "invalid" });
});

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
it("prices Solana token mints, omitting unknown or invalid entries", async () => {
  const { cg, calls } = setup(() => json({ [USDC]: { usd: 0.9995, last_updated_at: 1_797_388_196 }, Unknown1111111111111111111111111: {}, Bad: { usd: "x" } }));
  const prices = await cg.tokenPrices("solana", [USDC, "Unknown1111111111111111111111111", "Bad11111111111111111111111111111"]);
  expect(prices).toEqual({ [USDC]: { usd: 0.9995, observedAt: new Date(1_797_388_196_000).toISOString() } });
  expect(calls[0].url).toContain("/simple/token_price/solana?");
  expect(calls[0].url).toContain("include_last_updated_at=true");
  expect(calls[0].url).toContain(`contract_addresses=${USDC}`);
});

it("refuses token price requests with unsafe mints or too many of them", async () => {
  const { cg, calls } = setup(() => json({}));
  await expect(cg.tokenPrices("solana", ["../x"])).rejects.toMatchObject({ reason: "invalid" });
  await expect(cg.tokenPrices("solana", Array.from({ length: 101 }, () => USDC))).rejects.toMatchObject({ reason: "invalid" });
  expect(await cg.tokenPrices("solana", [])).toEqual({});
  expect(calls).toHaveLength(0);
});

it("reads a fixed daily range so history does not slide", async () => {
  const from = Date.UTC(2026, 11, 1), to = Date.UTC(2026, 11, 16);
  const { cg, calls } = setup(() => json({ prices: [[from, 100], [from + 86_400_000, 101]] }));
  const chart = await cg.chartRange("solana", from, to);
  expect(chart.points).toEqual([{ t: from, usd: 100 }, { t: from + 86_400_000, usd: 101 }]);
  expect(calls[0].url).toContain("/coins/solana/market_chart/range?");
  expect(calls[0].url).toContain(`from=${from / 1000}&to=${to / 1000}`);
  expect(calls[0].url).toContain("interval=daily");
  await expect(cg.chartRange("solana", to, from)).rejects.toMatchObject({ reason: "invalid" });
  await expect(cg.chartRange("solana", from, from + 100 * 86_400_000)).rejects.toMatchObject({ reason: "invalid" });
  await expect(cg.chartRange("bad id", from, to)).rejects.toMatchObject({ reason: "invalid" });
  expect(calls).toHaveLength(1);
});

it("only honors a loopback stub origin from the environment", async () => {
  const seen: string[] = [];
  const transport = (async (input: RequestInfo | URL) => { seen.push(String(input)); return json([row("solana")]); }) as unknown as typeof fetch;
  const env = (base?: string) => ({ COINGECKO_API_KEY: key, COINGECKO_API_PLAN: "demo", FATHOM_TEST_COINGECKO_BASE: base });
  await configuredCoinGecko(env("http://127.0.0.1:4010"), transport, () => epoch)!.markets({ ids: ["solana"] });
  await configuredCoinGecko(env("https://evil.example"), transport, () => epoch)!.markets({ ids: ["solana"] });
  await configuredCoinGecko(env("http://127.0.0.1.evil.example:80"), transport, () => epoch)!.markets({ ids: ["solana"] });
  expect(seen[0]).toMatch(/^http:\/\/127\.0\.0\.1:4010\/api\/v3\/coins\/markets/);
  expect(seen[1]).toMatch(/^https:\/\/api\.coingecko\.com\//);
  expect(seen[2]).toMatch(/^https:\/\/api\.coingecko\.com\//);
});

it("rejects unsafe ids and ranges before any request", async () => {
  const { cg, calls } = setup(() => json([]));
  await expect(cg.chart("../etc", 7)).rejects.toMatchObject({ reason: "invalid" });
  await expect(cg.chart("solana", 400 as never)).rejects.toMatchObject({ reason: "invalid" });
  await expect(cg.markets({ ids: ["a b"] })).rejects.toMatchObject({ reason: "invalid" });
  expect(calls).toHaveLength(0);
});

it("limits concurrent upstream requests", async () => {
  let active = 0, peak = 0;
  const { cg } = setup(async () => {
    active++; peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    return json([row("solana")]);
  });
  await Promise.all(Array.from({ length: 12 }, (_, i) => cg.markets({ ids: ["id" + i] })));
  expect(peak).toBeLessThanOrEqual(4);
});
