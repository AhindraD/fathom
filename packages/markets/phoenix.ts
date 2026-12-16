import { z } from "zod";

/**
 * CP-16a. Read-only Phoenix perpetual market facts. The venue's public REST API is the only source.
 * Nothing here authenticates, signs or sends. Numbers keep the venue's units, and the funding sign is
 * stated once: a positive rate means longs pay shorts.
 */

export const PHOENIX_API = "https://perp-api.phoenix.trade";
type Transport = typeof fetch;

const level = z.tuple([z.number().positive(), z.number().nonnegative()]);
const marketPayload = z.object({
  symbol: z.string(),
  marketStatus: z.string(),
  tickSize: z.number().positive(),
  baseLotsDecimals: z.int().min(0).max(9),
  takerFee: z.number().min(0).max(0.1),
  makerFee: z.number().min(-0.1).max(0.1),
  leverageTiers: z.array(z.object({ maxLeverage: z.number().positive(), maxSizeBaseLots: z.number().nonnegative() })).min(1),
  riskFactors: z.object({ maintenance: z.number().positive().max(100) }),
  fundingIntervalSeconds: z.number().positive(),
  maxFundingRatePerIntervalPercentage: z.number().nonnegative(),
  openInterestCapBaseLots: z.string().regex(/^\d+$/),
  isolatedOnly: z.boolean(),
  commodityMetadata: z.object({ isAfterHours: z.boolean(), status: z.string() }).optional(),
  metadata: z.object({ assetClass: z.string().optional(), calendar: z.object({ id: z.string(), nextMarketTransitionUtc: z.string().nullable().optional() }).optional() }).optional(),
});
const statsPayload = z.object({
  symbol: z.string(),
  timestamp_ms: z.string().regex(/^\d+$/),
  mark_price: z.number().positive(),
  oracle_price: z.number().positive(),
  prev_day_mark_price: z.number().positive().nullable().optional(),
  open_interest: z.number().nonnegative(),
  day_volume_usd: z.number().nonnegative(),
  current_funding_rate: z.number(),
  eight_hour_funding_rate: z.number(),
  annualized_funding_rate: z.number(),
});
const bookPayload = z.object({ slot: z.number().int().nonnegative(), symbol: z.string(), bids: z.array(level), asks: z.array(level) });
const ratesPayload = z.object({
  symbol: z.string(),
  rates: z.array(z.object({ timestamp: z.number().int().positive(), fundingRatePercentage: z.string().regex(/^-?\d+(\.\d+)?$/) })),
});
const markPayload = z.object({ symbol: z.string(), markPrice: z.object({ price: z.number().positive(), slot: z.number().int().nonnegative() }) });
const statusPayload = z.object({ active: z.boolean(), runningState: z.string(), gated: z.boolean(), withdrawalsAvailable: z.boolean() });

export type PerpBook = { slot: number; bids: [number, number][]; asks: [number, number][] };
export type PerpFacts = {
  symbol: string;
  status: string;
  afterHours: boolean;
  assetClass: string | null;
  nextTransition: string | null;
  exchange: { running: string; gated: boolean; withdrawals: boolean } | null;
  markPrice: number;
  oraclePrice: number;
  prevDayMark: number | null;
  openInterest: number;
  openInterestCap: number;
  dayVolumeUsd: number;
  /** Percent paid per hour. Positive: longs pay shorts. */
  hourlyFundingPct: number;
  /** Percent per eight hours, the venue's quoted rate F. */
  eightHourFundingPct: number;
  annualizedFundingPct: number;
  takerFee: number;
  makerFee: number;
  maxLeverage: number;
  maxLeverageSize: number;
  /** Maintenance margin as a fraction of initial margin. */
  maintenanceFactor: number;
  lotSize: number;
  tickSize: number;
  isolatedOnly: boolean;
  statsAtMs: number;
  /** Slot of the venue mark price read, compared with the book slot to detect a feed gap. */
  markSlot: number;
  book: PerpBook;
  recentFunding: { at: number; ratePct: number }[];
};

export class PhoenixError extends Error {
  constructor(readonly reason: "unavailable" | "invalid" | "missing", message: string) {
    super(message);
  }
}

async function get<T>(transport: Transport, path: string, schema: z.ZodType<T>): Promise<T> {
  let response: Response;
  try {
    response = await transport(PHOENIX_API + path, { signal: AbortSignal.timeout(7000), cache: "no-store", redirect: "error" });
  } catch {
    throw new PhoenixError("unavailable", "The perpetual venue did not respond.");
  }
  if (response.status === 404) throw new PhoenixError("missing", "The venue has no such market.");
  if (!response.ok) throw new PhoenixError("unavailable", "The perpetual venue returned an error.");
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new PhoenixError("invalid", "The venue response failed validation and was discarded.");
  return parsed.data;
}

export function normalize(raw: { market: unknown; stats: unknown; book: unknown; rates: unknown; mark: unknown; status: unknown }, symbol: string): PerpFacts {
  const market = marketPayload.parse(raw.market);
  const stats = statsPayload.parse(raw.stats);
  const book = bookPayload.parse(raw.book);
  const rates = ratesPayload.parse(raw.rates);
  const mark = markPayload.parse(raw.mark);
  const status = statusPayload.safeParse(raw.status);
  if (![market.symbol, stats.symbol, book.symbol, rates.symbol, mark.symbol].every((s) => s === symbol)) {
    throw new PhoenixError("invalid", "The venue returned data for a different market.");
  }
  const lot = 10 ** -market.baseLotsDecimals;
  const [top] = market.leverageTiers;
  return {
    symbol,
    status: market.marketStatus,
    afterHours: market.commodityMetadata?.isAfterHours ?? false,
    assetClass: market.metadata?.assetClass ?? null,
    nextTransition: market.metadata?.calendar?.nextMarketTransitionUtc ?? null,
    exchange: status.success
      ? { running: status.data.runningState, gated: status.data.gated, withdrawals: status.data.withdrawalsAvailable }
      : null,
    markPrice: stats.mark_price,
    oraclePrice: stats.oracle_price,
    prevDayMark: stats.prev_day_mark_price ?? null,
    openInterest: stats.open_interest,
    openInterestCap: Number(market.openInterestCapBaseLots) * lot,
    dayVolumeUsd: stats.day_volume_usd,
    hourlyFundingPct: stats.current_funding_rate,
    eightHourFundingPct: stats.eight_hour_funding_rate,
    annualizedFundingPct: stats.annualized_funding_rate,
    takerFee: market.takerFee,
    makerFee: market.makerFee,
    maxLeverage: top.maxLeverage,
    maxLeverageSize: top.maxSizeBaseLots * lot,
    maintenanceFactor: market.riskFactors.maintenance / 100,
    lotSize: lot,
    tickSize: market.tickSize,
    isolatedOnly: market.isolatedOnly,
    statsAtMs: Number(stats.timestamp_ms),
    markSlot: mark.markPrice.slot,
    book: { slot: book.slot, bids: book.bids, asks: book.asks },
    recentFunding: rates.rates.map((r) => ({ at: r.timestamp * 1000, ratePct: Number(r.fundingRatePercentage) })).sort((a, b) => a.at - b.at),
  };
}

export async function readPerp(transport: Transport, symbol: string): Promise<PerpFacts> {
  if (!/^[A-Z0-9]{2,12}$/.test(symbol)) throw new PhoenixError("invalid", "Unsupported market symbol.");
  const [market, stats, book, rates, mark, status] = await Promise.all([
    get(transport, `/v1/view/exchange/market/${symbol}`, z.unknown()),
    get(transport, `/v1/market/${symbol}/stats/latest`, z.unknown()),
    get(transport, `/v1/view/orderbook/${symbol}`, z.unknown()),
    get(transport, `/v1/funding/${symbol}/rates?limit=8`, z.unknown()),
    get(transport, `/v1/market/${symbol}/mark-price`, z.unknown()),
    get(transport, "/v1/view/exchange/status", z.unknown()).catch(() => null),
  ]);
  try {
    return normalize({ market, stats, book, rates, mark, status }, symbol);
  } catch (error) {
    if (error instanceof PhoenixError) throw error;
    throw new PhoenixError("invalid", "The venue response failed validation and was discarded.");
  }
}

export type Impact = { filled: boolean; average: number | null; slippageBps: number | null; notionalFilled: number };

/** Walk one side of the book for a USD notional. Slippage is against the mid price. Partial depth reports filled=false. */
export function bookImpact(book: PerpBook, side: "buy" | "sell", notionalUsd: number): Impact {
  const bestBid = book.bids[0]?.[0];
  const bestAsk = book.asks[0]?.[0];
  if (!(notionalUsd > 0) || bestBid === undefined || bestAsk === undefined) return { filled: false, average: null, slippageBps: null, notionalFilled: 0 };
  const levels = side === "buy" ? book.asks : book.bids;
  let remaining = notionalUsd;
  let size = 0;
  for (const [price, quantity] of levels) {
    const take = Math.min(remaining, price * quantity);
    size += take / price;
    remaining -= take;
    if (remaining <= 1e-9) break;
  }
  const filledNotional = notionalUsd - Math.max(remaining, 0);
  if (size === 0) return { filled: false, average: null, slippageBps: null, notionalFilled: 0 };
  const average = filledNotional / size;
  const mid = (bestBid + bestAsk) / 2;
  const slip = ((side === "buy" ? average - mid : mid - average) / mid) * 10_000;
  return { filled: remaining <= 1e-9, average, slippageBps: slip, notionalFilled: filledNotional };
}

const STALE_AFTER_MS = 60_000;
// Solana slots are about 400 ms. A book more than 150 slots behind the oracle read is a feed gap.
const SLOT_GAP = 150;

export type Health = { status: "fresh" | "stale" | "gap"; ageMs: number; reason: string | null };

/** Compares the stats timestamp with the clock and the book slot with the mark slot. Never fills a gap. */
export function feedHealth(facts: Pick<PerpFacts, "statsAtMs" | "markSlot" | "book">, nowMs: number): Health {
  const ageMs = Math.max(0, nowMs - facts.statsAtMs);
  if (ageMs > STALE_AFTER_MS) return { status: "stale", ageMs, reason: "Venue statistics are more than a minute old." };
  if (Math.abs(facts.markSlot - facts.book.slot) > SLOT_GAP) {
    return { status: "gap", ageMs, reason: "The order book and the mark price come from different moments." };
  }
  return { status: "fresh", ageMs, reason: null };
}

export type Funding = { payer: "longs" | "shorts" | "none"; perDayPctOfNotional: number; per1000Usd: number };

/** Carry for holding a position one day at the current hourly rate. Positive rates: longs pay. */
export function dailyCarry(hourlyPct: number, notionalUsd = 1000): Funding {
  const perDay = hourlyPct * 24;
  return {
    payer: hourlyPct > 0 ? "longs" : hourlyPct < 0 ? "shorts" : "none",
    perDayPctOfNotional: perDay,
    per1000Usd: (perDay / 100) * notionalUsd,
  };
}

/** Percent by which the mark sits above the venue index price. */
export const markVersusIndexPct = (mark: number, oracle: number) => (mark / oracle - 1) * 100;

export type PerpComparison =
  | { ok: true; vsReferencePct: number; vsIndexPct: number; basis: "regular" | "closed" }
  | { ok: false; reason: "no-reference" | "venue-closed" | "feed-gap" };

/** Perp mark versus the share reference. Withheld on a gap or when the venue is not active, never filled. */
export function comparePerp(input: { facts: Pick<PerpFacts, "markPrice" | "oraclePrice" | "status">; health: Health; reference: number | null; session: "regular" | "closed" }): PerpComparison {
  if (input.health.status !== "fresh") return { ok: false, reason: "feed-gap" };
  if (input.facts.status !== "active") return { ok: false, reason: "venue-closed" };
  if (input.reference === null) return { ok: false, reason: "no-reference" };
  return {
    ok: true,
    vsReferencePct: (input.facts.markPrice / input.reference - 1) * 100,
    vsIndexPct: markVersusIndexPct(input.facts.markPrice, input.facts.oraclePrice),
    basis: input.session,
  };
}
