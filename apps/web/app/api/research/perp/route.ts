import { bookImpact, comparePerp, dailyCarry, PhoenixError } from "@fathom/markets/phoenix";
import { noStore } from "@/lib/coingecko";
import { PERP_SYMBOL, readPerpCached } from "@/lib/perp-read";

export const dynamic = "force-dynamic";

/** Read-only NVDA perpetual market state from Phoenix. Mainnet research only. Nothing is signed or placed. */
export async function GET() {
  try {
    const { now, facts, health, session, lastClose, reference, referenceConfigured } = await readPerpCached();
    const referencePrice = reference ? Number(reference.value) : null;
    return Response.json(
      {
        observedAt: new Date(now).toISOString(),
        network: "mainnet",
        source: "phoenix",
        symbol: PERP_SYMBOL,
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
        referenceConfigured,
        comparison: comparePerp({ facts, health, reference: referencePrice, session }),
        executable: false,
      },
      { headers: noStore },
    );
  } catch (error) {
    const status = error instanceof PhoenixError && error.reason === "missing" ? 404 : 502;
    return Response.json({ error: error instanceof PhoenixError ? error.reason : "unavailable" }, { status, headers: noStore });
  }
}
