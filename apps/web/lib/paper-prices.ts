import { CoinGeckoError } from "@fathom/markets/coingecko";
import { coingecko } from "./coingecko";
import { PAPER_LENGTH, PAPER_START, paperPath } from "./paper-path";

const DAY = 86_400_000;

/** Real SOL daily closes for the fixed practice window. Server side, so a crafted request cannot supply its own prices. */
export async function paperPrices() {
  const cg = coingecko();
  if (!cg) throw new CoinGeckoError("unconfigured");
  const from = Date.parse(PAPER_START + "T00:00:00Z");
  const chart = await cg.chartRange("solana", from, from + PAPER_LENGTH * DAY);
  return { start: PAPER_START, prices: paperPath(chart.points) };
}
