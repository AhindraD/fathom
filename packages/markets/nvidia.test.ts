import { expect, it, vi } from "vitest";
import type { MarketRow } from "./coingecko";
import { compareNvidia, fmpObservation, readFmpQuote, trackerObservation, usSession } from "./nvidia";

const utc = (s: string) => Date.parse(s);

it("classifies the US cash session in winter and summer time", () => {
  // 10:00 ET Tuesday in December: regular, last close was Monday 16:00 ET = 21:00Z
  expect(usSession(utc("2026-12-15T15:00:00Z"))).toEqual({ session: "regular", lastClose: "2026-12-14T21:00:00.000Z" });
  // 16:00 ET exactly is closed, and that day is its own last close
  expect(usSession(utc("2026-12-15T21:00:00Z"))).toEqual({ session: "closed", lastClose: "2026-12-15T21:00:00.000Z" });
  // Wednesday 21:00 ET Dec 16 02:00Z next day
  expect(usSession(utc("2026-12-16T02:00:00Z"))).toEqual({ session: "closed", lastClose: "2026-12-15T21:00:00.000Z" });
  // Saturday and pre-market Monday both point at Friday 16:00 ET
  expect(usSession(utc("2026-12-12T18:00:00Z")).lastClose).toBe("2026-12-11T21:00:00.000Z");
  expect(usSession(utc("2026-12-14T13:00:00Z"))).toEqual({ session: "closed", lastClose: "2026-12-11T21:00:00.000Z" });
  // Summer: 10:30 EDT = 14:30Z, close 16:00 EDT = 20:00Z
  expect(usSession(utc("2026-07-14T14:30:00Z"))).toEqual({ session: "regular", lastClose: "2026-07-13T20:00:00.000Z" });
});

const quote = { symbol: "NVDA", price: 119.22, timestamp: 1797368400, exchange: "NASDAQ" }; // 2026-12-15T21:00:00Z
const now = utc("2026-12-16T02:00:00Z");

it("turns an FMP quote into a share reference observation and rejects bad payloads", () => {
  const o = fmpObservation([quote], "NVDA", now, "closed")!;
  expect(o).toMatchObject({ instrumentId: "nvda-nasdaq", priceKind: "reference", unit: "USD/share", session: "regular",
    observedAt: "2026-12-15T21:00:00.000Z", quality: "stale", value: "119.22", source: "fmp" });
  expect(fmpObservation([quote], "NVDA", utc("2026-12-15T15:00:30Z"), "regular")).toBeNull(); // timestamp ahead of receipt is not reordered
  expect(fmpObservation([{ ...quote, timestamp: utc("2026-12-15T15:00:00Z") / 1000 }], "NVDA", utc("2026-12-15T15:00:30Z"), "regular")!.quality).toBe("fresh");
  expect(fmpObservation([{ ...quote, timestamp: utc("2026-12-15T14:50:00Z") / 1000 }], "NVDA", utc("2026-12-15T15:00:30Z"), "regular")!.quality).toBe("stale");
  for (const bad of [[], [{ ...quote, price: 0 }], [{ ...quote, symbol: "AMD" }], [{ ...quote, timestamp: "x" }], {}, null])
    expect(fmpObservation(bad, "NVDA", now, "closed")).toBeNull();
});

it("reads the quote with a key in the query and never leaks it on failure", async () => {
  const transport = vi.fn(async () => Response.json([quote])) as unknown as typeof fetch;
  const obs = await readFmpQuote("NVDA", { apiKey: "k-123456789", transport, now: () => now });
  expect(obs?.value).toBe("119.22");
  expect(String((transport as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain("symbol=NVDA");
  const down = vi.fn(async () => { throw new Error("k-123456789 boom"); }) as unknown as typeof fetch;
  await expect(readFmpQuote("NVDA", { apiKey: "k-123456789", transport: down, now: () => now })).resolves.toBeNull();
  const denied = vi.fn(async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
  await expect(readFmpQuote("NVDA", { apiKey: "k-123456789", transport: denied, now: () => now })).resolves.toBeNull();
});

const row: MarketRow = {
  id: "nvidia-xstock", symbol: "NVDAX", name: "NVIDIA xStock", image: null, price: 122.4, marketCap: 1, volume24h: 1, rank: 194,
  change: { d1: 0, d7: 0, d14: 0, d30: 0 }, updatedAt: "2026-12-16T01:58:00.000Z",
};
const mint = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";

it("builds a tracker observation and compares it with the verified close", () => {
  const tracker = trackerObservation(row, now)!;
  expect(tracker).toMatchObject({ unit: "USD/raw-token", priceKind: "aggregate", session: "continuous", quality: "fresh", value: "122.4" });
  const reference = fmpObservation([quote], "NVDA", now, "closed")!;
  const out = compareNvidia({ tracker: row, mint, reference, now });
  expect(out.session).toBe("closed");
  expect(out.result).toMatchObject({ basis: "change-versus-close" });
  expect((out.result as { percent: number }).percent).toBeCloseTo(100 * (122.4 / 119.22 - 1), 6);
});

it("withholds the comparison for a stale tracker, a missing or misaligned reference and a missing mint", () => {
  expect(trackerObservation({ ...row, updatedAt: "2026-12-16T01:00:00.000Z" }, now)!.quality).toBe("stale");
  expect(compareNvidia({ tracker: { ...row, updatedAt: "2026-12-16T01:00:00.000Z" }, mint, reference: fmpObservation([quote], "NVDA", now, "closed"), now }).result)
    .toMatchObject({ reason: "unverified-token" });
  expect(compareNvidia({ tracker: row, mint, reference: null, now }).result).toMatchObject({ reason: "missing-reference" });
  const old = fmpObservation([{ ...quote, timestamp: utc("2026-12-11T21:00:00Z") / 1000 }], "NVDA", now, "closed");
  expect(compareNvidia({ tracker: row, mint, reference: old, now }).result).toMatchObject({ reason: "unaligned" });
  expect(compareNvidia({ tracker: { ...row, price: null }, mint, reference: null, now }).result).toMatchObject({ reason: "unverified-token" });
});
