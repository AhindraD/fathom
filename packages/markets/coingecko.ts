import { z } from "zod";

// Server-side CoinGecko client. Vendor payloads stop here: callers get normalized, validated values.
// Injected transport and clock keep tests offline. Errors expose a category only, never a URL or key.

export type Plan = "demo" | "basic" | "analyst" | "lite" | "pro" | "enterprise";
export type CgConfig = { plan: Plan; apiKey: string; transport: typeof fetch; now: () => number; baseUrl?: string };
export type FailureReason = "unconfigured" | "limited" | "unavailable" | "invalid";

export class CoinGeckoError extends Error {
  constructor(readonly reason: FailureReason) {
    super(reason);
    this.name = "CoinGeckoError";
  }
}

const MARKETS_TTL = 60_000;
const CHART_TTL = 300_000;
const MAX_CONCURRENT = 4;
const idPattern = /^[a-z0-9][a-z0-9._-]{0,99}$/;
const chartDays = [7, 14, 30, 90] as const;
export type ChartDays = (typeof chartDays)[number];

const num = z.number().finite().nullable().optional();
const marketRow = z.object({
  id: z.string().min(1),
  symbol: z.string().min(1),
  name: z.string().min(1),
  image: z.string().nullable().optional(),
  current_price: num,
  market_cap: num,
  total_volume: num,
  market_cap_rank: z.int().nullable().optional(),
  price_change_percentage_24h_in_currency: num,
  price_change_percentage_7d_in_currency: num,
  price_change_percentage_14d_in_currency: num,
  price_change_percentage_30d_in_currency: num,
  last_updated: z.string().nullable().optional(),
});
const marketsPayload = z.array(marketRow);
const platformsPayload = z.object({ id: z.string(), platforms: z.record(z.string(), z.string()) });
const chartPayload = z.object({ prices: z.array(z.tuple([z.number().finite(), z.number().finite()])) });

export type MarketRow = {
  id: string; symbol: string; name: string; image: string | null;
  price: number | null; marketCap: number | null; volume24h: number | null; rank: number | null;
  change: { d1: number | null; d7: number | null; d14: number | null; d30: number | null };
  updatedAt: string | null;
};
export type ChartPoint = { t: number; usd: number };

// Onchain (GeckoTerminal) pools. Numbers arrive as strings. A bad field becomes null, a bad shape is rejected.
const loose = z.unknown();
const poolsPayload = z.object({
  data: z.array(z.object({
    attributes: z.object({
      address: z.string().min(1), name: z.string().min(1), base_token_price_usd: loose, pool_created_at: z.string().nullable().optional(),
      market_cap_usd: loose, fdv_usd: loose, reserve_in_usd: loose,
      price_change_percentage: z.record(z.string(), loose).optional(), volume_usd: z.record(z.string(), loose).optional(),
      transactions: z.record(z.string(), z.object({ buys: loose, sells: loose })).optional(),
    }),
    relationships: z.object({
      base_token: z.object({ data: z.object({ id: z.string() }).nullable().optional() }).optional(),
      dex: z.object({ data: z.object({ id: z.string() }).nullable().optional() }).optional(),
    }).optional(),
  })),
  included: z.array(z.object({
    id: z.string(), attributes: z.object({
      address: z.string(), name: z.string().optional(), symbol: z.string().optional(), image_url: z.string().nullable().optional(),
    }),
  })).optional(),
});
const toNumber = (v: unknown) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export type OnchainPool = {
  address: string; name: string; symbol: string | null; tokenName: string | null; tokenAddress: string | null;
  image: string | null; dex: string | null; price: number | null; change1h: number | null; change24h: number | null;
  volume24h: number | null; liquidity: number | null; valuation: number | null; valuationKind: "market-cap" | "fdv" | null;
  createdAt: string | null; buys24h: number | null; sells24h: number | null;
};
const mintPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const networkPattern = /^[a-z0-9][a-z0-9-]{0,39}$/;

export function createClient({ plan, apiKey, transport, now, baseUrl }: CgConfig) {
  const cache = new Map<string, { at: number; ttl: number; value: unknown }>();
  const inflight = new Map<string, Promise<unknown>>();
  const waiting: (() => void)[] = [];
  let active = 0;
  let cooldownUntil = 0;
  const demo = plan === "demo";
  const host = demo ? "api" : "pro-api";
  const header = demo ? "x-cg-demo-api-key" : "x-cg-pro-api-key";

  async function slot<T>(work: () => Promise<T>): Promise<T> {
    if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
    active++;
    try {
      return await work();
    } finally {
      active--;
      waiting.shift()?.();
    }
  }

  async function fetchJson(url: string): Promise<unknown> {
    if (!apiKey.trim()) throw new CoinGeckoError("unconfigured");
    if (now() < cooldownUntil) throw new CoinGeckoError("limited");
    let response: Response;
    try {
      response = await transport(url, {
        headers: { [header]: apiKey, accept: "application/json" },
        signal: AbortSignal.timeout(8000),
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw new CoinGeckoError("unavailable");
    }
    if (response.status === 429) {
      const retry = response.headers.get("retry-after");
      const wait = retry && /^\d+$/.test(retry) ? Number(retry) * 1000 : 60_000;
      cooldownUntil = now() + Math.min(Math.max(wait, 1000), 300_000);
      throw new CoinGeckoError("limited");
    }
    if (!response.ok) throw new CoinGeckoError("unavailable");
    try {
      return await response.json();
    } catch {
      throw new CoinGeckoError("invalid");
    }
  }

  /** Cached, deduplicated, concurrency-bounded GET against the plan host. */
  async function get<T>(path: string, schema: z.ZodType<T>, ttl: number): Promise<T> {
    const url = `${baseUrl ?? `https://${host}.coingecko.com`}/api/v3${path}`;
    const hit = cache.get(url);
    if (hit && now() - hit.at < hit.ttl) return hit.value as T;
    const running = inflight.get(url);
    if (running) return running as Promise<T>;
    const job = slot(() => fetchJson(url))
      .then((raw) => {
        const parsed = schema.safeParse(raw);
        if (!parsed.success) throw new CoinGeckoError("invalid");
        cache.set(url, { at: now(), ttl, value: parsed.data });
        if (cache.size > 200) cache.delete(cache.keys().next().value!);
        return parsed.data;
      })
      .finally(() => inflight.delete(url));
    inflight.set(url, job);
    return job;
  }

  return { get, ttl: { markets: MARKETS_TTL, chart: CHART_TTL, static: 3_600_000 } };
}

export function createCoinGecko(config: CgConfig) {
  const client = createClient(config);

  async function markets(opts: { ids?: string[]; category?: string; perPage?: number; page?: number }) {
    const { ids, category } = opts;
    const perPage = opts.perPage ?? 50;
    const page = opts.page ?? 1;
    if ((ids && (!ids.length || ids.length > 100 || ids.some((id) => !idPattern.test(id)))) ||
        (category !== undefined && !idPattern.test(category)) ||
        !Number.isInteger(perPage) || perPage < 1 || perPage > 250 || !Number.isInteger(page) || page < 1)
      throw new CoinGeckoError("invalid");
    const query = new URLSearchParams({ vs_currency: "usd", order: "market_cap_desc",
      per_page: String(perPage), page: String(page), sparkline: "false",
      price_change_percentage: "24h,7d,14d,30d" });
    if (ids) query.set("ids", ids.join(","));
    if (category) query.set("category", category);
    const rows = await client.get(`/coins/markets?${query}`, marketsPayload, client.ttl.markets);
    return rows.map((r): MarketRow => ({
      id: r.id, symbol: r.symbol.toUpperCase(), name: r.name, image: r.image ?? null,
      price: r.current_price ?? null, marketCap: r.market_cap ?? null,
      volume24h: r.total_volume ?? null, rank: r.market_cap_rank ?? null,
      change: {
        d1: r.price_change_percentage_24h_in_currency ?? null,
        d7: r.price_change_percentage_7d_in_currency ?? null,
        d14: r.price_change_percentage_14d_in_currency ?? null,
        d30: r.price_change_percentage_30d_in_currency ?? null,
      },
      updatedAt: r.last_updated ?? null,
    }));
  }

  async function chart(id: string, days: ChartDays) {
    if (!idPattern.test(id) || !chartDays.includes(days)) throw new CoinGeckoError("invalid");
    const payload = await client.get(
      `/coins/${id}/market_chart?vs_currency=usd&days=${days}&interval=daily`, chartPayload, client.ttl.chart);
    const points: ChartPoint[] = payload.prices.map(([t, usd]) => ({ t, usd }));
    return { id, days, points };
  }

  /** Trending pools on a network over 24h. Tokens are unvetted: callers must show liquidity and age beside any price. */
  async function trendingPools(network: string): Promise<OnchainPool[]> {
    if (!networkPattern.test(network)) throw new CoinGeckoError("invalid");
    const payload = await client.get(
      `/onchain/networks/${network}/trending_pools?page=1&include=base_token&duration=24h`, poolsPayload, client.ttl.markets);
    const tokens = new Map((payload.included ?? []).map((t) => [t.id, t.attributes]));
    return payload.data.map(({ attributes: a, relationships }) => {
      const base = relationships?.base_token?.data?.id ? tokens.get(relationships.base_token.data.id) : undefined;
      const cap = toNumber(a.market_cap_usd);
      const fdv = toNumber(a.fdv_usd);
      const h24 = a.transactions?.h24;
      return {
        address: a.address, name: a.name, symbol: base?.symbol ?? null, tokenName: base?.name ?? null,
        tokenAddress: base?.address ?? null, image: base?.image_url ?? null, dex: relationships?.dex?.data?.id ?? null,
        price: toNumber(a.base_token_price_usd), change1h: toNumber(a.price_change_percentage?.h1),
        change24h: toNumber(a.price_change_percentage?.h24), volume24h: toNumber(a.volume_usd?.h24),
        liquidity: toNumber(a.reserve_in_usd), valuation: cap ?? fdv,
        valuationKind: cap !== null ? "market-cap" : fdv !== null ? "fdv" : null,
        createdAt: a.pool_created_at ?? null, buys24h: toNumber(h24?.buys), sells24h: toNumber(h24?.sells),
      };
    });
  }

  /** Daily USD points between two instants (at most 91 days). The window is explicit so callers can keep it fixed. */
  async function chartRange(id: string, fromMs: number, toMs: number) {
    if (!idPattern.test(id) || !Number.isSafeInteger(fromMs) || !Number.isSafeInteger(toMs) || toMs <= fromMs ||
        toMs - fromMs > 91 * 86_400_000 || fromMs % 1000 || toMs % 1000) throw new CoinGeckoError("invalid");
    const payload = await client.get(
      `/coins/${id}/market_chart/range?vs_currency=usd&from=${fromMs / 1000}&to=${toMs / 1000}&interval=daily`,
      chartPayload, client.ttl.chart);
    const points: ChartPoint[] = payload.prices.map(([t, usd]) => ({ t, usd }));
    return { id, points };
  }

  /** USD price per Solana mint. Unknown mints and malformed entries are omitted, never zero-filled. */
  async function tokenPrices(network: "solana", mints: string[]): Promise<Record<string, { usd: number; observedAt: string }>> {
    if (network !== "solana" || mints.length > 100 || mints.some((m) => !mintPattern.test(m))) throw new CoinGeckoError("invalid");
    const unique = [...new Set(mints)];
    if (!unique.length) return {};
    const payload = await client.get(
      `/simple/token_price/${network}?contract_addresses=${unique.join(",")}&vs_currencies=usd&include_last_updated_at=true`,
      z.record(z.string(), z.unknown()), client.ttl.markets);
    const out: Record<string, { usd: number; observedAt: string }> = {};
    for (const mint of unique) {
      const entry = z.object({ usd: z.number().positive().finite(), last_updated_at: z.int().positive() }).safeParse(payload[mint]);
      if (entry.success) out[mint] = { usd: entry.data.usd, observedAt: new Date(entry.data.last_updated_at * 1000).toISOString() };
    }
    return out;
  }

  /** Contract address per chain id as CoinGecko declares it. Blank entries are dropped. */
  async function platforms(id: string) {
    if (!idPattern.test(id)) throw new CoinGeckoError("invalid");
    const payload = await client.get(
      `/coins/${id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`,
      platformsPayload, client.ttl.static);
    return Object.fromEntries(Object.entries(payload.platforms).filter(([, address]) => address.trim() !== ""));
  }

  return { markets, chart, chartRange, platforms, trendingPools, tokenPrices, client };
}

export type CoinGecko = ReturnType<typeof createCoinGecko>;

const planNames = z.enum(["demo", "basic", "analyst", "lite", "pro", "enterprise"]);
/** Reads key and plan from env. Returns null when either is missing or ambiguous. */
export function configuredCoinGecko(
  env: Record<string, string | undefined>, transport: typeof fetch, now: () => number,
): CoinGecko | null {
  const apiKey = env.COINGECKO_API_KEY?.trim();
  const labels = env.COINGECKO_API_PLAN?.toLowerCase().match(/[a-z]+/g) ?? [];
  const tiers = labels.filter((w) => planNames.safeParse(w).success || w === "free");
  if (!apiKey || tiers.length !== 1) return null;
  const plan = planNames.safeParse(tiers[0] === "free" ? "demo" : tiers[0]);
  // Tests may point the client at a loopback stub. Any other origin is ignored so a key cannot be redirected.
  const stub = env.FATHOM_TEST_COINGECKO_BASE;
  const baseUrl = stub && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(stub) ? stub : undefined;
  return plan.success ? createCoinGecko({ plan: plan.data, apiKey, transport, now, baseUrl }) : null;
}
