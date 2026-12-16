import { compareNvidia, readFmpQuote } from "@fathom/markets/nvidia";
import { coingecko, failure, noStore } from "@/lib/coingecko";

export const dynamic = "force-dynamic";
const TRACKER = "nvidia-xstock";

/** NVIDIA xStock (CoinGecko) versus the NVDA share reference (FMP). The comparison is withheld when inputs do not align. */
export async function GET() {
  const cg = coingecko();
  if (!cg) return Response.json({ error: "unconfigured" }, { status: 503, headers: noStore });
  try {
    const now = Date.now();
    const fmpKey = process.env.FMP_API_KEY?.trim();
    const [[row], platforms, reference] = await Promise.all([
      cg.markets({ ids: [TRACKER] }),
      cg.platforms(TRACKER),
      fmpKey ? readFmpQuote("NVDA", { apiKey: fmpKey, transport: fetch, now: () => now }) : Promise.resolve(null),
    ]);
    const mint = platforms.solana;
    if (!row || !mint) return Response.json({ error: "unavailable" }, { status: 502, headers: noStore });
    const out = compareNvidia({ tracker: row, mint, reference, now });
    return Response.json(
      {
        observedAt: new Date(now).toISOString(),
        session: out.session,
        lastClose: out.lastClose,
        tracker: {
          symbol: "NVDAx", name: row.name, price: row.price, observedAt: row.updatedAt, mint,
          change7d: row.change.d7, source: "coingecko",
        },
        reference: reference
          ? { symbol: "NVDA", price: Number(reference.value), observedAt: reference.observedAt, quality: reference.quality, source: "fmp" }
          : null,
        referenceConfigured: Boolean(fmpKey),
        comparison: out.result,
        perp: null,
      },
      { headers: noStore },
    );
  } catch (error) {
    return failure(error);
  }
}
