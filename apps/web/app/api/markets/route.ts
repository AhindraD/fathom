import { coingecko, failure, noStore } from "@/lib/coingecko";
import { universe } from "@/lib/discovery";

export const dynamic = "force-dynamic";

/** Discover universe: Solana ecosystem by market cap plus SOL, BTC and ETH anchors. Range is 7 or 14 days. */
export async function GET(request: Request) {
  const days = new URL(request.url).searchParams.get("days");
  if (days !== "7" && days !== "14") return Response.json({ error: "invalid" }, { status: 400, headers: noStore });
  const cg = coingecko();
  if (!cg) return Response.json({ error: "unconfigured" }, { status: 503, headers: noStore });
  try {
    const [ecosystem, anchors] = await Promise.all([
      cg.markets({ category: "solana-ecosystem", perPage: 60 }),
      cg.markets({ ids: ["solana", "bitcoin", "ethereum"] }),
    ]);
    const range = days === "7" ? 7 : 14;
    const { assets, hidden } = universe([...anchors, ...ecosystem], range);
    const times = [...anchors, ...ecosystem].flatMap((r) => (r.updatedAt ? [Date.parse(r.updatedAt)] : []));
    return Response.json(
      {
        source: "coingecko", days: range, hiddenStablecoins: hidden,
        observedAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
        assets: assets.slice(0, 48),
      },
      { headers: noStore },
    );
  } catch (error) {
    return failure(error);
  }
}
