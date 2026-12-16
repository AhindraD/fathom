import { failure, noStore } from "@/lib/coingecko";
import { paperPrices } from "@/lib/paper-prices";

export const dynamic = "force-dynamic";

/** The fixed price path paper trading replays: real SOL daily closes from CoinGecko. */
export async function GET() {
  try {
    const { start, prices } = await paperPrices();
    return Response.json({ source: "coingecko", asset: "SOL", start, prices }, { headers: noStore });
  } catch (error) {
    return failure(error);
  }
}
