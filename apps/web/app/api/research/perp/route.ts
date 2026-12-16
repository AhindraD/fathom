import { readFmpQuote, usSession } from "@fathom/markets/nvidia";
import { bookImpact, comparePerp, dailyCarry, feedHealth, PhoenixError, readPerp } from "@fathom/markets/phoenix";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { noStore } from "@/lib/coingecko";

export const dynamic = "force-dynamic";
const SYMBOL = "NVDA";
const TTL_MS = 5_000;

type Outcome = { status: number; body: unknown };
let cached: { at: number; outcome: Outcome } | undefined;
let inflight: Promise<Outcome> | undefined;

function env() {
  if (!process.env.FMP_API_KEY) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

async function compute(): Promise<Outcome> {
  env();
  const now = Date.now();
  try {
    const fmpKey = process.env.FMP_API_KEY?.trim();
    const [facts, reference] = await Promise.all([
      readPerp(fetch, SYMBOL),
      fmpKey ? readFmpQuote(SYMBOL, { apiKey: fmpKey, transport: fetch, now: () => now }) : Promise.resolve(null),
    ]);
    const health = feedHealth(facts, now);
    const { session, lastClose } = usSession(now);
    const referencePrice = reference ? Number(reference.value) : null;
    const comparison = comparePerp({ facts, health, reference: referencePrice, session });
    return {
      status: 200,
      body: {
        observedAt: new Date(now).toISOString(),
        network: "mainnet",
        source: "phoenix",
        symbol: SYMBOL,
        unit: "USD per contract. One contract tracks one NVDA share, as the venue states.",
        session,
        lastClose,
        health,
        market: {
          status: facts.status,
          afterHours: facts.afterHours,
          nextTransition: facts.nextTransition,
          exchange: facts.exchange,
          markPrice: facts.markPrice,
          oraclePrice: facts.oraclePrice,
          prevDayMark: facts.prevDayMark,
          openInterest: facts.openInterest,
          openInterestCap: facts.openInterestCap,
          dayVolumeUsd: facts.dayVolumeUsd,
          takerFee: facts.takerFee,
          makerFee: facts.makerFee,
          maxLeverage: facts.maxLeverage,
          maxLeverageSize: facts.maxLeverageSize,
          lotSize: facts.lotSize,
          isolatedOnly: facts.isolatedOnly,
          statsAt: new Date(facts.statsAtMs).toISOString(),
        },
        funding: {
          hourlyPct: facts.hourlyFundingPct,
          eightHourPct: facts.eightHourFundingPct,
          annualizedPct: facts.annualizedFundingPct,
          carry: dailyCarry(facts.hourlyFundingPct),
          recent: facts.recentFunding.map((r) => ({ at: new Date(r.at).toISOString(), ratePct: r.ratePct })),
        },
        book: {
          bestBid: facts.book.bids[0]?.[0] ?? null,
          bestAsk: facts.book.asks[0]?.[0] ?? null,
          impact: {
            buy1000: bookImpact(facts.book, "buy", 1_000),
            sell1000: bookImpact(facts.book, "sell", 1_000),
            buy10000: bookImpact(facts.book, "buy", 10_000),
            sell10000: bookImpact(facts.book, "sell", 10_000),
          },
        },
        reference: reference ? { price: referencePrice, observedAt: reference.observedAt, quality: reference.quality } : null,
        referenceConfigured: Boolean(fmpKey),
        comparison,
        executable: false,
      },
    };
  } catch (error) {
    if (error instanceof PhoenixError) {
      return { status: error.reason === "missing" ? 404 : 502, body: { error: error.reason } };
    }
    return { status: 502, body: { error: "unavailable" } };
  }
}

/** Read-only NVDA perpetual market state from Phoenix. Mainnet research only. Nothing is signed or placed. */
export async function GET() {
  if (cached && Date.now() - cached.at < TTL_MS) {
    return Response.json(cached.outcome.body, { status: cached.outcome.status, headers: noStore });
  }
  inflight ??= compute().then((outcome) => {
    if (outcome.status === 200) cached = { at: Date.now(), outcome };
    return outcome;
  }).finally(() => {
    inflight = undefined;
  });
  const outcome = await inflight;
  return Response.json(outcome.body, { status: outcome.status, headers: noStore });
}
