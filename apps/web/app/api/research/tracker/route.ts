import { assessTracker, readMintFacts, readRoute, type RouteFacts } from "@fathom/execution/tracker";
import { CoinGeckoError } from "@fathom/markets/coingecko";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { coingecko, noStore } from "@/lib/coingecko";

export const dynamic = "force-dynamic";
const TRACKER = "nvidia-xstock";
const SYMBOL = "NVDAx";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TTL_MS = 60_000;

type Outcome = { status: number; body: unknown };
let cached: { at: number; mint: string; body: unknown } | undefined;
let inflight: Promise<Outcome> | undefined;

function env() {
  if (!process.env.HELIUS_API_KEY || !process.env.JUPITER_API_KEY) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

async function assess(mint: string) {
  const now = Date.now();
  const heliusKey = process.env.HELIUS_API_KEY;
  const facts = heliusKey ? await readMintFacts("https://mainnet.helius-rpc.com/?api-key=" + encodeURIComponent(heliusKey), mint) : null;
  const key = process.env.JUPITER_API_KEY;
  const none: RouteFacts = {
    status: "unavailable",
    reason: !key ? "Route checks are not configured for this deployment." : "Route checks were skipped because the mint could not be read.",
  };
  const sample = facts ? String(10 ** Math.max(facts.decimals - 1, 0)) : null;
  // Sequential on purpose: the route provider allows about one request per second.
  const sell = key && sample ? await readRoute(fetch, key, mint, USDC, sample) : none;
  if (key && sample) await new Promise((done) => setTimeout(done, 1100));
  const buy = key && sample ? await readRoute(fetch, key, USDC, mint, "1000000") : none;
  const out = assessTracker({ expectedMint: mint, expectedSymbol: SYMBOL, mint: facts, sell, buy, nowSeconds: Math.floor(now / 1000) });
  return {
    observedAt: new Date(now).toISOString(),
    network: "mainnet" as const,
    mint,
    symbol: SYMBOL,
    verdict: out.verdict,
    executable: out.executable,
    checks: out.checks,
    sources: ["CoinGecko (mint address)", "Solana mainnet account read", "Jupiter indicative quotes"],
  };
}

async function compute(): Promise<Outcome> {
  const cg = coingecko();
  if (!cg) return { status: 503, body: { error: "unconfigured" } };
  env();
  try {
    const mint = (await cg.platforms(TRACKER)).solana;
    if (!mint) return { status: 502, body: { error: "unavailable" } };
    if (cached && cached.mint === mint && Date.now() - cached.at < TTL_MS) return { status: 200, body: cached.body };
    const body = await assess(mint);
    // A verdict built from a failed read is not cached, so the next request can recover.
    if (body.checks.every((c) => c.status !== "unavailable" || c.id === "execution")) cached = { at: Date.now(), mint, body };
    return { status: 200, body };
  } catch (error) {
    const reason = error instanceof CoinGeckoError ? error.reason : "unavailable";
    return { status: reason === "limited" ? 429 : reason === "unconfigured" ? 503 : 502, body: { error: reason } };
  }
}

/** Read-only per-mint verification of the NVIDIA tracker. Mainnet research only, nothing is signed. */
export async function GET() {
  inflight ??= compute().finally(() => {
    inflight = undefined;
  });
  const result = await inflight;
  return Response.json(result.body, { status: result.status, headers: noStore });
}
