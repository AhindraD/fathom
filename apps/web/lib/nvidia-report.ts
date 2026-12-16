// Client-side view of GET /api/research/nvidia, shared by Research and the landing page.

export type Comparison =
  | { basis: "premium-discount" | "change-versus-close"; percent: number; ageMs: number; perShare: number }
  | { reason: "unverified-token" | "invalid-price" | "missing-reference" | "invalid-reference" | "unaligned" };

export type Report = {
  observedAt: string;
  session: "regular" | "closed";
  lastClose: string;
  tracker: { symbol: string; name: string; price: number | null; observedAt: string | null; mint: string; change7d: number | null };
  reference: { symbol: string; price: number; observedAt: string; quality: "fresh" | "stale" } | null;
  referenceConfigured: boolean;
  comparison: Comparison;
};

export type ReportState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; report: Report };

const failures: Record<number, string> = {
  429: "CoinGecko is rate limiting requests. Try again in a minute.",
  503: "CoinGecko access is not configured for this deployment.",
};

export async function loadReport(): Promise<ReportState> {
  try {
    const response = await fetch("/api/research/nvidia", { cache: "no-store" });
    if (!response.ok) {
      return { status: "error", message: failures[response.status] ?? "The NVIDIA data source did not respond. Nothing is shown rather than a guess." };
    }
    return { status: "ready", report: (await response.json()) as Report };
  } catch {
    return { status: "error", message: "The network request failed. Nothing is shown rather than a guess." };
  }
}

export const withheld: Record<string, string> = {
  "missing-reference": "No share price is available from the reference source.",
  "invalid-reference": "The share price failed validation and was discarded.",
  "unverified-token": "The tracker price could not be verified or is out of date.",
  "invalid-price": "A price failed validation and was discarded.",
  unaligned: "The share and tracker prices are not from matching times, so they are not compared.",
};
