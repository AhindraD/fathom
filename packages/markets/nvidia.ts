import { createRegistry, ObservationV1, type Observation } from "@fathom/contracts";
import { z } from "zod";
import type { MarketRow } from "./coingecko";
import { compareTracker } from "./reference";

// NVIDIA across instruments. Tracker price: CoinGecko (NVIDIA xStock on Solana). Share reference: FMP.
// CoinGecko does not price the underlying share, so the two sources stay separate and labeled.

const ET = "America/New_York";
const MINUTE = 60_000;

function easternParts(ms: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: ET, hourCycle: "h23", weekday: "short", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric",
    }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]),
  );
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hour: Number(parts.hour), minute: Number(parts.minute), weekday: parts.weekday as string,
  };
}
function offsetMinutes(ms: number) {
  const p = easternParts(ms);
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / MINUTE) * MINUTE) / MINUTE;
}
function easternToUtc(year: number, month: number, day: number, hour: number, minute: number) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let result = guess - offsetMinutes(guess) * MINUTE;
  result = guess - offsetMinutes(result) * MINUTE;
  return result;
}

/**
 * US cash equity session for an instant. Holidays are not modeled: on a holiday the share reference
 * will not match this close and the comparison is withheld instead of guessed.
 */
export function usSession(nowMs: number) {
  const p = easternParts(nowMs);
  const minutes = p.hour * 60 + p.minute;
  const weekday = !["Sat", "Sun"].includes(p.weekday);
  const regular = weekday && minutes >= 9 * 60 + 30 && minutes < 16 * 60;
  let date = new Date(Date.UTC(p.year, p.month - 1, p.day));
  const closedToday = weekday && minutes >= 16 * 60;
  if (!closedToday) date = new Date(date.getTime() - 86_400_000);
  while ([0, 6].includes(date.getUTCDay())) date = new Date(date.getTime() - 86_400_000);
  const close = easternToUtc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), 16, 0);
  return { session: (regular ? "regular" : "closed") as "regular" | "closed", lastClose: new Date(close).toISOString() };
}

const fmpPayload = z.array(z.object({ symbol: z.string(), price: z.number().positive(), timestamp: z.int().positive() })).min(1);

export function fmpObservation(raw: unknown, symbol: string, nowMs: number, session: "regular" | "closed"): Observation | null {
  const parsed = fmpPayload.safeParse(raw);
  if (!parsed.success || parsed.data[0].symbol !== symbol) return null;
  const { price, timestamp } = parsed.data[0];
  const observed = timestamp * 1000;
  const fresh = session === "regular" && nowMs - observed <= MINUTE;
  const result = ObservationV1.safeParse({
    version: 1, id: `fmp:${symbol}:${observed}`, instrumentId: "nvda-nasdaq", source: "fmp",
    priceKind: "reference", unit: "USD/share", session: "regular", observedAt: new Date(observed).toISOString(),
    receivedAt: new Date(nowMs).toISOString(), delayMs: Math.max(0, nowMs - observed),
    quality: fresh ? "fresh" : "stale", value: String(price),
  });
  return result.success ? result.data : null;
}

/** Latest regular-session quote. Returns null on any failure so the UI can say the reference is unavailable. */
export async function readFmpQuote(
  symbol: string, cfg: { apiKey: string; transport: typeof fetch; now: () => number },
): Promise<Observation | null> {
  if (!/^[A-Z.]{1,10}$/.test(symbol) || !cfg.apiKey.trim()) return null;
  try {
    const response = await cfg.transport(
      `https://financialmodelingprep.com/stable/quote?symbol=${symbol}&apikey=${encodeURIComponent(cfg.apiKey)}`,
      { signal: AbortSignal.timeout(6000), redirect: "error", cache: "no-store" },
    );
    if (!response.ok) return null;
    const now = cfg.now();
    return fmpObservation(await response.json(), symbol, now, usSession(now).session);
  } catch {
    return null;
  }
}

const TRACKER_STALE_AFTER = 10 * MINUTE;

export function trackerObservation(row: MarketRow, nowMs: number): Observation | null {
  if (row.price === null || !row.updatedAt) return null;
  const observed = Date.parse(row.updatedAt);
  if (!Number.isFinite(observed)) return null;
  const received = Math.max(nowMs, observed);
  const result = ObservationV1.safeParse({
    version: 1, id: `coingecko:${row.id}:${observed}`, instrumentId: "nvdax-solana", source: "coingecko",
    priceKind: "aggregate", unit: "USD/raw-token", session: "continuous",
    observedAt: new Date(observed).toISOString(), receivedAt: new Date(received).toISOString(),
    delayMs: received - observed, quality: nowMs - observed <= TRACKER_STALE_AFTER ? "fresh" : "stale",
    value: String(row.price),
  });
  return result.success ? result.data : null;
}

const common = {
  version: 1, underlyingId: "nvidia", quote: "USD", validFrom: "2026-01-01T00:00:00.000Z", validUntil: null,
};

export function compareNvidia(input: { tracker: MarketRow; mint: string; reference: Observation | null; now: number }) {
  const { session, lastClose } = usSession(input.now);
  const token = trackerObservation(input.tracker, input.now);
  if (!token) return { session, lastClose, token: null, result: { reason: "unverified-token" } as const };
  // CoinGecko declares the Solana mint. The one-to-one multiplier is the issuer's stated design, not verified here.
  const registry = createRegistry([
    { ...common, id: "nvdax-solana", kind: "token", symbol: "NVDAx", issuer: "xstocks", decimals: 8, multiplier: "1",
      network: "solana", mint: input.mint },
    { ...common, id: "nvda-nasdaq", kind: "share", symbol: "NVDA", issuer: "nasdaq", decimals: 0, multiplier: "1",
      venue: "nasdaq", securityId: "NVDA" },
  ]);
  const result = compareTracker(
    registry,
    { tokenId: "nvdax-solana", shareId: "nvda-nasdaq", mint: input.mint, issuer: "xstocks", network: "solana" },
    token, input.reference, session, lastClose,
  );
  return { session, lastClose, token, result };
}
