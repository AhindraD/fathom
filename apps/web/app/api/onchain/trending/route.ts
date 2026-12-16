import { coingecko, failure, noStore } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

/** Trending Solana pools from CoinGecko's onchain data. Discovery only: these tokens are unvetted. */
export async function GET() {
  const cg = coingecko();
  if (!cg) return Response.json({ error: "unconfigured" }, { status: 503, headers: noStore });
  try {
    const pools = await cg.trendingPools("solana");
    return Response.json(
      { source: "coingecko-onchain", network: "solana", observedAt: new Date().toISOString(), pools: pools.slice(0, 12) },
      { headers: noStore },
    );
  } catch (error) {
    return failure(error);
  }
}
