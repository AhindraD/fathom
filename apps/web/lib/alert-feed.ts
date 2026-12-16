import type { Reading } from "@fathom/portfolio/alerts";
import { readingsFrom } from "./alert-readings";
import { readPerpCached } from "./perp-read";
import { readSol } from "./sol-read";

/** Alertable readings for server side checks, built from the same reads the public endpoints serve. A failed read is simply absent. */
export async function serverReadings(): Promise<Reading[]> {
  const [sol, perp] = await Promise.allSettled([readSol(), readPerpCached()]);
  const venue = perp.status === "fulfilled" ? perp.value : null;
  return readingsFrom(
    sol.status === "fulfilled" ? sol.value : null,
    venue && {
      health: venue.health,
      market: { markPrice: venue.facts.markPrice, statsAt: new Date(venue.facts.statsAtMs).toISOString() },
      funding: { eightHourPct: venue.facts.eightHourFundingPct },
    },
  );
}
