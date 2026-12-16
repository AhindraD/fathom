import type { Evidence } from "@fathom/portfolio/report";
import { readingsFrom } from "./alert-readings";

const obj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null);
const text = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const isoOrNull = (v: unknown) => {
  const s = text(v);
  return s && Number.isFinite(Date.parse(s)) ? s : null;
};

const SOL = { label: "SOL / USD", unit: "USD", source: "coingecko" } as const;

/**
 * Turns the public read endpoints into dated evidence. SOL and the perp come through the same checks the alerts use, so a stale or
 * partial reading is absent rather than guessed. The NVDA comparison is evidence only when the server did not withhold it.
 */
export function evidenceFrom(sol: unknown, perp: unknown, nvidia: unknown): Evidence[] {
  const out: Evidence[] = [];
  for (const r of readingsFrom(sol, perp)) {
    if (r.metric === "sol-usd") out.push({ id: "sol-usd", ...SOL, value: r.value, observedAt: r.observedAt, visibility: "public" });
    if (r.metric === "nvda-perp-mark") out.push({ id: "nvda-perp-mark", label: "NVDA-PERP mark", unit: "USD", source: "phoenix", value: r.value, observedAt: r.observedAt, visibility: "public" });
    if (r.metric === "nvda-perp-funding-8h") {
      out.push({ id: "nvda-perp-funding-8h", label: "NVDA-PERP funding", unit: "percent-8h", source: "phoenix", value: r.value, observedAt: r.observedAt, visibility: "public" });
    }
  }

  const report = obj(nvidia);
  const tracker = obj(report?.tracker);
  const trackerPrice = num(tracker?.price);
  const trackerAt = isoOrNull(tracker?.observedAt);
  if (trackerPrice !== null && trackerPrice > 0 && trackerAt) {
    out.push({ id: "nvdax-price", label: "NVDAx tracker price", unit: "USD", source: "coingecko", value: trackerPrice, observedAt: trackerAt, visibility: "public" });
    const reference = obj(report?.reference);
    const sharePrice = num(reference?.price);
    const shareAt = isoOrNull(reference?.observedAt);
    const comparison = obj(report?.comparison);
    const percent = num(comparison?.percent);
    if (reference?.quality === "fresh" && sharePrice !== null && sharePrice > 0 && shareAt && percent !== null) {
      out.push({ id: "nvda-share-price", label: "NVDA share reference", unit: "USD", source: "fmp", value: sharePrice, observedAt: shareAt, visibility: "public" });
      const older = Math.min(Date.parse(trackerAt), Date.parse(shareAt));
      out.push({ id: "nvdax-vs-share", label: "NVDAx versus share", unit: "percent", source: "fathom", value: percent, observedAt: new Date(older).toISOString(), visibility: "public" });
    }
  }
  return out;
}
