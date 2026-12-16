import { coingecko, failure, noStore } from "@/lib/coingecko";
import { chartSummary } from "@/lib/discovery";

export const dynamic = "force-dynamic";

/** Daily USD closes for one CoinGecko coin id over 7 or 14 days. Gaps stay gaps. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "";
  const days = params.get("days");
  if (!/^[a-z0-9][a-z0-9._-]{0,99}$/.test(id) || (days !== "7" && days !== "14"))
    return Response.json({ error: "invalid" }, { status: 400, headers: noStore });
  const cg = coingecko();
  if (!cg) return Response.json({ error: "unconfigured" }, { status: 503, headers: noStore });
  try {
    const range = days === "7" ? 7 : 14;
    const chart = await cg.chart(id, range);
    const summary = chartSummary(chart.points, range);
    return Response.json({ source: "coingecko", id, days: range, ...summary }, { headers: noStore });
  } catch (error) {
    return failure(error);
  }
}
