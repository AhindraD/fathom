import { readFmpQuote, usSession } from "@fathom/markets/nvidia";
import { feedHealth, readPerp, type PerpFacts } from "@fathom/markets/phoenix";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const PERP_SYMBOL = "NVDA";
const TTL_MS = 5_000;

export type PerpRead = {
  now: number;
  facts: PerpFacts;
  health: ReturnType<typeof feedHealth>;
  session: "regular" | "closed";
  lastClose: string;
  reference: Awaited<ReturnType<typeof readFmpQuote>>;
  referenceConfigured: boolean;
};

let cached: { at: number; read: PerpRead } | undefined;
let inflight: Promise<PerpRead> | undefined;

function env() {
  if (!process.env.FMP_API_KEY) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

async function load(): Promise<PerpRead> {
  env();
  const now = Date.now();
  const fmpKey = process.env.FMP_API_KEY?.trim();
  const [facts, reference] = await Promise.all([
    readPerp(fetch, PERP_SYMBOL),
    fmpKey ? readFmpQuote(PERP_SYMBOL, { apiKey: fmpKey, transport: fetch, now: () => now }) : Promise.resolve(null),
  ]);
  const { session, lastClose } = usSession(now);
  return { now, facts, health: feedHealth(facts, now), session, lastClose, reference, referenceConfigured: Boolean(fmpKey) };
}

/** One read shared by every caller for a few seconds, with concurrent requests deduplicated. Failures are not cached. */
export async function readPerpCached(): Promise<PerpRead> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.read;
  inflight ??= load()
    .then((read) => {
      cached = { at: Date.now(), read };
      return read;
    })
    .finally(() => {
      inflight = undefined;
    });
  return inflight;
}
