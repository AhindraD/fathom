import { configuredCoinGecko, CoinGeckoError, type CoinGecko } from "@fathom/markets/coingecko";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

// One shared client per server process so the cache, concurrency bound and rate-limit cooldown are shared.
let client: CoinGecko | null | undefined;

export function coingecko(): CoinGecko | null {
  if (client === undefined) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (!process.env.COINGECKO_API_KEY && existsSync(file)) process.loadEnvFile(file);
    client = configuredCoinGecko(process.env, fetch, Date.now);
  }
  return client;
}

/** Maps a thrown error to an HTTP status and a safe category. */
export function failure(error: unknown) {
  const reason = error instanceof CoinGeckoError ? error.reason : "unavailable";
  const status = reason === "invalid" ? 400 : reason === "limited" ? 429 : reason === "unconfigured" ? 503 : 502;
  return Response.json({ error: reason }, { status, headers: { "Cache-Control": "no-store" } });
}

export const noStore = { "Cache-Control": "no-store" } as const;
