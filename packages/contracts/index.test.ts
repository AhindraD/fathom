import { describe, expect, it } from "vitest";
import { createRegistry, formatUnits, InstrumentV1, ObservationV1, parseUnits } from "./index";

// Synthetic identifiers, no production mints or executable routes.
const start = "2026-01-01T00:00:00.000Z";
const split = "2026-06-01T00:00:00.000Z";
const base = {
  version: 1, issuer: "fixture", quote: "USD", decimals: 9,
  validFrom: start, validUntil: null, multiplier: "1",
};
const sol = { ...base, id: "native-sol", symbol: "SOL", underlyingId: "sol", network: "fixture", kind: "native" };
const wrapped = { ...sol, id: "wrapped-sol", kind: "token", mint: "fixture-wsol" };
const share = { ...base, id: "nvda-share", underlyingId: "nvidia", symbol: "NVDA", kind: "share", securityId: "fixture-nvda", venue: "fixture" };
const tracker = { ...wrapped, id: "nvda-tracker", mint: "fixture-tracker", underlyingId: "nvidia", symbol: "NVDAx" };
const perp = { ...base, id: "nvda-perp", underlyingId: "nvidia", symbol: "NVDA", kind: "perp", marketId: "fixture-market", venue: "fixture", network: "fixture" };

describe("identity", () => {
  const registry = createRegistry([sol, wrapped, share, tracker, perp]);
  it("keeps symbol collisions inspectable without resolving them as IDs", () => {
    expect(registry.search("sol", start)).toHaveLength(2);
    expect(registry.lookup("SOL", start)).toBeUndefined();
    expect(registry.lookup(wrapped.id, start)?.kind).toBe("token");
    expect(registry.lookup(sol.id, start)?.kind).toBe("native");
  });
  it("compares three distinct forms of NVIDIA exposure", () => {
    expect(registry.compare("nvidia", start).map(i => i.kind)).toEqual(["share","token","perp"]);
    expect(registry.search("NVDA", start)).toHaveLength(2);
  });
  it("rejects duplicate routes, invalid intervals and repurposed IDs", () => {
    expect(() => createRegistry([wrapped, { ...wrapped, id: "alias" }])).toThrow(/Overlapping/);
    expect(() => createRegistry([wrapped, { ...wrapped, mint: "replacement" }])).toThrow(/reassigned/);
    expect(() => createRegistry([{ ...sol, validUntil: start }])).toThrow();
  });
  it("applies a multiplier change at the exact boundary", () => {
    const records = createRegistry([{ ...tracker, validFrom: split, multiplier: "2" }, { ...tracker, validUntil: split }]);
    expect(records.lookup(tracker.id, start)?.multiplier).toBe("1");
    expect(records.lookup(tracker.id, split)?.multiplier).toBe("2");
    expect(Object.isFrozen(records.lookup(tracker.id, split))).toBe(true);
  });
  it("rejects unknown versions, extra fields and missing identity data", () => {
    for (const delta of [{ version: 2 }, { price: 1 }, { mint: "" }, { multiplier: "0" }]) {
      expect(InstrumentV1.safeParse({ ...tracker, ...delta }).success).toBe(false);
    }
  });
});

describe("exact units", () => {
  it("converts lamports and USDC base units without floating point", () => {
    expect(formatUnits("1", 9)).toBe("0.000000001");
    expect(parseUnits("17.23", 6)).toBe("17230000");
    for (const raw of ["0", "1", "1000", "18446744073709551615"]) {
      for (const decimals of [0, 6, 9, 255]) expect(parseUnits(formatUnits(raw, decimals), decimals)).toBe(raw);
    }
  });
  it("refuses rounding, signs, scientific notation and unsafe scales", () => {
    for (const v of ["-1", "1e3", "0.0000001", "00", " 4"]) expect(() => parseUnits(v, 6)).toThrow();
    expect(() => formatUnits("2", 256)).toThrow();
  });
});

describe("observations", () => {
  const record = { version: 1, id: "obs", instrumentId: share.id, source: "fixture", priceKind: "reference",
    unit: "USD/share", session: "closed", observedAt: start, receivedAt: split, delayMs: null, quality: "stale", value: "102.30" };
  it("preserves a stale close without promoting it to a quote", () => {
    expect(ObservationV1.parse(record)).toEqual(record);
    expect(() => ObservationV1.parse({ ...record, observedAt: split, receivedAt: start })).toThrow();
  });
  it("distinguishes unavailable from zero", () => {
    expect(ObservationV1.parse({ ...record, quality: "missing", value: null }).value).toBeNull();
    expect(() => ObservationV1.parse({ ...record, quality: "missing", value: "0" })).toThrow();
    expect(() => ObservationV1.parse({ ...record, value: null })).toThrow();
  });
});
