import type { Reading } from "@fathom/portfolio/alerts";

const obj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null);
const text = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Turns the two public read endpoints into alertable readings. Anything stale, partial or malformed is left out, so
 * a rule on that metric reports a missing reading instead of crossing on a guess.
 */
export function readingsFrom(sol: unknown, perp: unknown): Reading[] {
  const out: Reading[] = [];

  const observation = obj(obj(sol)?.observation);
  const solValue = observation && observation.quality === "fresh" ? Number(text(observation.value)) : null;
  const solAt = text(observation?.observedAt);
  if (solValue !== null && Number.isFinite(solValue) && solAt) {
    out.push({ metric: "sol-usd", value: solValue, observedAt: solAt, source: "coingecko" });
  }

  const venue = obj(perp);
  const market = obj(venue?.market);
  const health = obj(venue?.health);
  const funding = obj(venue?.funding);
  const statsAt = text(market?.statsAt);
  if (health?.status === "fresh" && statsAt) {
    const mark = num(market?.markPrice);
    const rate = num(funding?.eightHourPct);
    if (mark !== null) out.push({ metric: "nvda-perp-mark", value: mark, observedAt: statsAt, source: "phoenix" });
    if (rate !== null) out.push({ metric: "nvda-perp-funding-8h", value: rate, observedAt: statsAt, source: "phoenix" });
  }
  return out;
}
