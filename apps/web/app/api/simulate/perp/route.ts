import { bookImpact, PhoenixError } from "@fathom/markets/phoenix";
import { simulateOpen, stress, uniformLiquidationMove } from "@fathom/portfolio/perp";
import { noStore } from "@/lib/coingecko";
import { PERP_SYMBOL, readPerpCached } from "@/lib/perp-read";

export const dynamic = "force-dynamic";
const SHOCKS = [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3];
const MAX_USD = 10_000_000;

/**
 * Paper perpetual entry against the live Phoenix book. Nothing is signed, authenticated or sent. A stale or
 * out-of-sync venue feed refuses the simulation so that no fresh exposure is modeled from old inputs.
 */
export async function POST(request: Request) {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "content-type" }, 415);
  const body = await request.json().catch(() => null);
  const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const notional = number(body?.notionalUsd);
  const collateral = number(body?.collateralUsd);
  if ((body?.side !== "long" && body?.side !== "short") || notional === null || collateral === null || notional <= 0 || notional > MAX_USD || collateral < 0 || collateral > MAX_USD) {
    return reply({ error: "invalid" }, 400);
  }
  try {
    const { facts, health, now } = await readPerpCached();
    if (health.status !== "fresh") return reply({ error: "stale-feed", reason: health.reason }, 409);
    if (facts.status !== "active") return reply({ error: "venue-closed" }, 409);
    const market = { symbol: PERP_SYMBOL, maxLeverage: facts.maxLeverage, maxLeverageSize: facts.maxLeverageSize, maintenanceFactor: facts.maintenanceFactor };
    const impact = bookImpact(facts.book, body.side === "long" ? "buy" : "sell", notional);
    const result = simulateOpen({
      collateral, market, side: body.side, requestedUsd: notional, mark: facts.markPrice, takerFee: facts.takerFee,
      hourlyFundingPct: facts.hourlyFundingPct,
      fill: impact.average === null ? null : { average: impact.average, filledUsd: impact.notionalFilled },
    });
    if (!result.ok) return reply({ ok: false, reason: result.reason });
    const { account, ...rest } = result;
    return reply({
      ...rest,
      observedAt: new Date(now).toISOString(),
      mark: facts.markPrice,
      slippageBps: impact.slippageBps,
      maxLeverage: facts.maxLeverage,
      uniformLiquidationMove: uniformLiquidationMove(account, [facts.markPrice]),
      stress: stress(account, [facts.markPrice], SHOCKS).map((r) => ({ shock: r.shock, equity: r.health.equity, buffer: r.health.buffer, belowMaintenance: r.health.belowMaintenance })),
      executable: false,
    });
  } catch (error) {
    return reply({ error: error instanceof PhoenixError ? error.reason : "unavailable" }, 502);
  }
}
