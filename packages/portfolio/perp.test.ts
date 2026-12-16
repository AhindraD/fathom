import { describe, expect, it } from "vitest";
import parity from "./fixtures/venue-margin-parity.json";
import { evaluate, fundingPerDay, isolatedLiquidationPrice, MarginError, requirement, simulateOpen, stress, uniformLiquidationMove, type Account, type MarginMarket } from "./perp";

const nvda: MarginMarket = { symbol: "NVDA", maxLeverage: 20, maxLeverageSize: 31975.443, maintenanceFactor: 0.5 };
const near = (a: number, b: number, rel = 1e-3, abs = 2e-4) => Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);

describe("venue parity (replay of a public account read, anonymized)", () => {
  it("has the diversity it claims", () => {
    expect(parity.single.length).toBeGreaterThanOrEqual(10);
    expect(parity.single.some((r) => r.size > 0)).toBe(true);
    expect(parity.single.some((r) => r.size < 0)).toBe(true);
    expect(parity.cross.legs.length).toBeGreaterThan(50);
  });

  it.each(parity.single.map((r) => [r.market.symbol + (r.size > 0 ? " long" : " short"), r] as const))("%s margin, equity and liquidation price match the venue", (_name, row) => {
    const account: Account = { collateral: row.collateral, unsettledFunding: row.unsettledFunding, legs: [{ market: row.market, size: row.size, entry: row.entry }] };
    const health = evaluate(account, [row.mark]);
    expect(near(health.initial, row.venue.initial)).toBe(true);
    expect(near(health.maintenance, row.venue.maintenance)).toBe(true);
    expect(near(health.equity, row.venueEquity, 1e-3, 2e-3)).toBe(true);
    const liquidation = isolatedLiquidationPrice(account);
    expect(liquidation).not.toBeNull();
    expect(near(liquidation!, row.venue.liquidation, 5e-4, 1e-4)).toBe(true);
  });

  it("cross margin sums every position and matches the venue's account totals", () => {
    const { cross } = parity;
    const account: Account = { collateral: cross.collateral, unsettledFunding: cross.unsettledFunding, legs: cross.legs.map((l) => ({ market: l.market, size: l.size, entry: l.entry })) };
    const health = evaluate(account, cross.legs.map((l) => l.mark));
    expect(near(health.maintenance, cross.venue.maintenance, 1e-3, 2e-3)).toBe(true);
    expect(near(health.initial, cross.venue.initial, 1e-3, 2e-3)).toBe(true);
    expect(near(health.equity, cross.venue.equity, 1e-3, 5e-3)).toBe(true);
    expect(near(health.unrealizedPnl, cross.venue.unrealizedPnl, 1e-2, 5e-3)).toBe(true);
  });
});

describe("margin arithmetic", () => {
  it("matches a hand calculation: 10 NVDA at 120 with 20x and a 50 percent maintenance factor", () => {
    const need = requirement(nvda, 10, 120);
    expect(need.initial).toBeCloseTo(60);
    expect(need.maintenance).toBeCloseTo(30);
  });

  it("long liquidation is below entry and short liquidation above, solving equity = maintenance", () => {
    const long: Account = { collateral: 120, unsettledFunding: 0, legs: [{ market: nvda, size: 10, entry: 120 }] };
    const liqLong = isolatedLiquidationPrice(long)!;
    expect(liqLong).toBeLessThan(120);
    expect(evaluate(long, [liqLong]).buffer).toBeCloseTo(0, 9);
    const short: Account = { collateral: 120, unsettledFunding: 0, legs: [{ market: nvda, size: -10, entry: 120 }] };
    const liqShort = isolatedLiquidationPrice(short)!;
    expect(liqShort).toBeGreaterThan(120);
    expect(evaluate(short, [liqShort]).buffer).toBeCloseTo(0, 9);
  });

  it("returns no liquidation price for a long that cannot reach one", () => {
    const rich: Account = { collateral: 5000, unsettledFunding: 0, legs: [{ market: nvda, size: 1, entry: 100 }] };
    expect(isolatedLiquidationPrice(rich)).toBeNull();
  });

  it("refuses sizes beyond the first leverage tier and bad inputs", () => {
    expect(() => requirement(nvda, 40000, 120)).toThrow(MarginError);
    expect(() => requirement(nvda, Number.NaN, 120)).toThrow(MarginError);
    expect(() => requirement(nvda, 1, 0)).toThrow(MarginError);
    expect(() => evaluate({ collateral: 1, unsettledFunding: 0, legs: [{ market: nvda, size: 1, entry: 100 }] }, [])).toThrow(MarginError);
  });

  it("reports usage as null when equity is not positive", () => {
    const wiped: Account = { collateral: 10, unsettledFunding: 0, legs: [{ market: nvda, size: 10, entry: 120 }] };
    const health = evaluate(wiped, [100]);
    expect(health.equity).toBeCloseTo(-190);
    expect(health.usagePct).toBeNull();
    expect(health.belowMaintenance).toBe(true);
  });
});

describe("stress", () => {
  const account: Account = {
    collateral: 400, unsettledFunding: 0,
    legs: [{ market: nvda, size: 10, entry: 120 }, { market: { ...nvda, symbol: "SOL", maxLeverage: 10 }, size: -20, entry: 150 }],
  };
  const marks = [120, 150];

  it("the uniform liquidation move is the exact root of the buffer", () => {
    const move = uniformLiquidationMove(account, marks);
    expect(move).not.toBeNull();
    const at = evaluate(account, marks.map((m) => m * (1 + move!)));
    expect(at.buffer).toBeCloseTo(0, 8);
    expect(evaluate(account, marks.map((m) => m * (1 + move! + 0.001))).buffer).not.toBeCloseTo(0, 2);
  });

  it("tabulates uniform shocks with equity falling for a net long", () => {
    const rows = stress({ ...account, legs: [account.legs[0]] }, [120], [-0.2, 0, 0.2]);
    expect(rows.map((r) => r.shock)).toEqual([-0.2, 0, 0.2]);
    expect(rows[0].health.equity).toBeLessThan(rows[1].health.equity);
    expect(rows[2].health.equity).toBeGreaterThan(rows[1].health.equity);
  });

  it("a hedged account with no maintenance requirement has no uniform liquidation move", () => {
    const flat: Account = { collateral: 100, unsettledFunding: 0, legs: [{ market: { ...nvda, maintenanceFactor: 0 }, size: 1, entry: 100 }, { market: { ...nvda, maintenanceFactor: 0 }, size: -1, entry: 100 }] };
    expect(uniformLiquidationMove(flat, [100, 100])).toBeNull();
  });
});

describe("funding", () => {
  it("longs pay at a positive rate and shorts receive", () => {
    expect(fundingPerDay(10, 120, 0.004)).toBeCloseTo(-1.152);
    expect(fundingPerDay(-10, 120, 0.004)).toBeCloseTo(1.152);
    expect(fundingPerDay(10, 120, -0.004)).toBeCloseTo(1.152);
  });
});

describe("simulateOpen", () => {
  const base = { market: nvda, mark: 120, takerFee: 0.00035, hourlyFundingPct: 0.004, collateral: 200 };

  it("fills, charges the fee to collateral and reports margin, liquidation and funding", () => {
    const out = simulateOpen({ ...base, side: "long", requestedUsd: 1000, fill: { average: 120.2, filledUsd: 1000 } });
    if (!out.ok) throw new Error("expected ok");
    expect(out.fee).toBeCloseTo(0.35);
    expect(out.contracts).toBeCloseTo(1000 / 120.2);
    expect(out.initialMargin).toBeCloseTo((out.contracts * 120) / 20);
    expect(out.maintenanceMargin).toBeCloseTo(out.initialMargin / 2);
    expect(out.accepted).toBe(true);
    expect(out.partial).toBe(false);
    expect(out.liquidationPrice).not.toBeNull();
    expect(out.liquidationPrice!).toBeLessThan(120.2);
    expect(out.fundingPerDay).toBeLessThan(0);
  });

  it("refuses an order whose initial margin exceeds collateral after the fee", () => {
    const out = simulateOpen({ ...base, collateral: 40, side: "short", requestedUsd: 1000, fill: { average: 120.1, filledUsd: 1000 } });
    if (!out.ok) throw new Error("expected ok");
    expect(out.accepted).toBe(false);
    expect(out.freeCollateral).toBeLessThan(0);
    expect(out.liquidationPrice!).toBeGreaterThan(120.1);
    expect(out.fundingPerDay).toBeGreaterThan(0);
  });

  it("marks a partial fill and sizes the position to what filled", () => {
    const out = simulateOpen({ ...base, side: "long", requestedUsd: 10_000, fill: { average: 120.5, filledUsd: 6000 } });
    if (!out.ok) throw new Error("expected ok");
    expect(out.partial).toBe(true);
    expect(out.filledUsd).toBe(6000);
    expect(out.contracts).toBeCloseTo(6000 / 120.5);
  });

  it("reports no depth, an oversize order and invalid input instead of guessing", () => {
    expect(simulateOpen({ ...base, side: "long", requestedUsd: 1000, fill: null })).toEqual({ ok: false, reason: "no-depth" });
    expect(simulateOpen({ ...base, market: { ...nvda, maxLeverageSize: 1 }, side: "long", requestedUsd: 1000, fill: { average: 120, filledUsd: 1000 } })).toEqual({ ok: false, reason: "beyond-first-tier" });
    expect(simulateOpen({ ...base, side: "long", requestedUsd: -5, fill: { average: 120, filledUsd: 1 } })).toEqual({ ok: false, reason: "invalid-input" });
    expect(simulateOpen({ ...base, collateral: Number.NaN, side: "long", requestedUsd: 5, fill: { average: 120, filledUsd: 5 } })).toEqual({ ok: false, reason: "invalid-input" });
  });
});
