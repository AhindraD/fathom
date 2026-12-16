import { describe, expect, it } from "vitest";
import fixture from "./fixtures/phoenix-nvda.json";
import { bookImpact, comparePerp, dailyCarry, feedHealth, normalize, PhoenixError, readPerp } from "./phoenix";

const at = fixture.capturedAt;
const raw = () => structuredClone({ market: fixture.market, stats: fixture.stats, book: fixture.book, rates: fixture.rates, mark: fixture.mark, status: fixture.status });
const statsAt = Number(fixture.stats.timestamp_ms);

function transportFor(parts: ReturnType<typeof raw>, overrides: Record<string, () => Response> = {}): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    const path = url.replace("https://perp-api.phoenix.trade", "");
    for (const [needle, make] of Object.entries(overrides)) if (path.includes(needle)) return make();
    const body = path.includes("/exchange/market/") ? parts.market
      : path.includes("/stats/latest") ? parts.stats
      : path.includes("/orderbook/") ? parts.book
      : path.includes("/funding/") ? parts.rates
      : path.includes("/mark-price") ? parts.mark
      : path.includes("/exchange/status") ? parts.status
      : null;
    return body === null ? new Response("{}", { status: 404 }) : Response.json(body);
  }) as typeof fetch;
}

describe("normalize", () => {
  const facts = normalize(raw(), "NVDA");

  it("keeps venue units and derives lot size from decimals", () => {
    expect(facts.symbol).toBe("NVDA");
    expect(facts.lotSize).toBeCloseTo(0.001);
    expect(facts.markPrice).toBe(120.17);
    expect(facts.oraclePrice).toBe(120.03);
    expect(facts.maxLeverage).toBe(20);
    expect(facts.maintenanceFactor).toBe(0.5);
    expect(facts.maxLeverageSize).toBeCloseTo(31975.443);
    expect(facts.openInterestCap).toBeCloseTo(31975.443);
    expect(facts.takerFee).toBe(0.00035);
    expect(facts.exchange).toEqual({ running: "active", gated: true, withdrawals: true });
  });

  it("orders funding history oldest first and treats rates as percent", () => {
    expect(facts.recentFunding.length).toBe(8);
    expect(facts.recentFunding[0].at).toBeLessThan(facts.recentFunding[7].at);
    const newest = [...fixture.rates.rates].sort((a, b) => b.timestamp - a.timestamp)[0];
    expect(facts.recentFunding[7].ratePct).toBe(Number(newest.fundingRatePercentage));
  });

  it("rejects data for a different market, malformed numbers and missing parts", () => {
    expect(() => normalize(raw(), "TSLA")).toThrow(PhoenixError);
    const bad = raw();
    (bad.stats as { mark_price: unknown }).mark_price = "120.2";
    expect(() => normalize(bad, "NVDA")).toThrow();
    const nobook = raw();
    (nobook.book as { bids: unknown }).bids = [[-1, 1]];
    expect(() => normalize(nobook, "NVDA")).toThrow();
  });

  it("tolerates a missing exchange status without inventing one", () => {
    const parts = raw();
    parts.status = null as never;
    expect(normalize(parts, "NVDA").exchange).toBeNull();
  });
});

describe("funding", () => {
  it("states that a positive rate means longs pay shorts", () => {
    const carry = dailyCarry(0.004227);
    expect(carry.payer).toBe("longs");
    expect(carry.perDayPctOfNotional).toBeCloseTo(0.1014, 3);
    expect(carry.per1000Usd).toBeCloseTo(1.0145, 3);
    expect(dailyCarry(-0.01).payer).toBe("shorts");
    expect(dailyCarry(0).payer).toBe("none");
  });

  it("fixture sign agrees with the venue rule: mark above index means longs pay", () => {
    const facts = normalize(raw(), "NVDA");
    expect(facts.markPrice).toBeGreaterThan(facts.oraclePrice);
    expect(facts.hourlyFundingPct).toBeGreaterThan(0);
    expect(facts.eightHourFundingPct / facts.hourlyFundingPct).toBeCloseTo(8, 0);
  });
});

describe("bookImpact", () => {
  const book = normalize(raw(), "NVDA").book;

  it("fills inside the first level at its price", () => {
    const impact = bookImpact(book, "buy", 100);
    expect(impact.filled).toBe(true);
    expect(impact.average).toBeCloseTo(fixture.book.asks[0][0], 2);
    expect(impact.slippageBps).toBeGreaterThan(0);
  });

  it("walks levels and worsens slippage with size, on both sides", () => {
    const small = bookImpact(book, "buy", 500);
    const large = bookImpact(book, "buy", 20_000);
    expect(large.average!).toBeGreaterThan(small.average!);
    expect(large.slippageBps!).toBeGreaterThan(small.slippageBps!);
    const sell = bookImpact(book, "sell", 20_000);
    expect(sell.average!).toBeLessThan(120.17);
    expect(sell.slippageBps!).toBeGreaterThan(0);
  });

  it("reports partial depth instead of extrapolating", () => {
    const thin = { slot: 1, bids: [[100, 1]] as [number, number][], asks: [[101, 1]] as [number, number][] };
    const impact = bookImpact(thin, "buy", 1000);
    expect(impact.filled).toBe(false);
    expect(impact.notionalFilled).toBeCloseTo(101);
  });

  it("returns an empty result for an empty book or a non-positive size", () => {
    expect(bookImpact({ slot: 1, bids: [], asks: [] }, "buy", 100).filled).toBe(false);
    expect(bookImpact(book, "buy", 0).average).toBeNull();
    expect(bookImpact(book, "sell", -5).average).toBeNull();
  });
});

describe("feed gap and comparison", () => {
  const facts = normalize(raw(), "NVDA");

  it("is fresh when statistics are recent and the slots agree", () => {
    expect(feedHealth(facts, statsAt + 5_000).status).toBe("fresh");
  });

  it("flags stale statistics", () => {
    const health = feedHealth(facts, statsAt + 61_000);
    expect(health.status).toBe("stale");
    expect(health.reason).toMatch(/minute old/);
  });

  it("flags a book that lags the mark by many slots", () => {
    const gapped = { ...facts, markSlot: facts.book.slot + 500 };
    expect(feedHealth(gapped, statsAt + 1_000).status).toBe("gap");
  });

  it("compares with the share reference only while the feed is healthy and the market is active", () => {
    const good = feedHealth(facts, statsAt + 1_000);
    const ok = comparePerp({ facts, health: good, reference: 120, session: "regular" });
    expect(ok).toMatchObject({ ok: true, basis: "regular" });
    if (ok.ok) {
      expect(ok.vsReferencePct).toBeCloseTo((120.17 / 120 - 1) * 100, 6);
      expect(ok.vsIndexPct).toBeCloseTo((120.17 / 120.03 - 1) * 100, 6);
    }
    expect(comparePerp({ facts, health: feedHealth(facts, statsAt + 120_000), reference: 120, session: "regular" })).toEqual({ ok: false, reason: "feed-gap" });
    expect(comparePerp({ facts: { ...facts, status: "closed" }, health: good, reference: 120, session: "closed" })).toEqual({ ok: false, reason: "venue-closed" });
    expect(comparePerp({ facts, health: good, reference: null, session: "closed" })).toEqual({ ok: false, reason: "no-reference" });
  });
});

describe("readPerp", () => {
  it("reads all parts through the injected transport", async () => {
    const facts = await readPerp(transportFor(raw()), "NVDA");
    expect(facts.markSlot).toBe(fixture.mark.markPrice.slot);
    expect(facts.recentFunding.length).toBe(8);
    expect(at).toBeTruthy();
  });

  it("rejects an unsafe symbol before any request", async () => {
    let called = 0;
    const spy = (async () => { called += 1; return Response.json({}); }) as typeof fetch;
    await expect(readPerp(spy, "../x")).rejects.toMatchObject({ reason: "invalid" });
    expect(called).toBe(0);
  });

  it("maps an unknown market, an outage and a bad payload to distinct reasons", async () => {
    await expect(readPerp(transportFor(raw(), { "/exchange/market/": () => new Response("{}", { status: 404 }) }), "NVDA")).rejects.toMatchObject({ reason: "missing" });
    await expect(readPerp(transportFor(raw(), { "/stats/latest": () => new Response("no", { status: 503 }) }), "NVDA")).rejects.toMatchObject({ reason: "unavailable" });
    await expect(readPerp(transportFor(raw(), { "/orderbook/": () => Response.json({ slot: "x" }) }), "NVDA")).rejects.toMatchObject({ reason: "invalid" });
    const down = (async () => { throw new Error("offline"); }) as typeof fetch;
    await expect(readPerp(down, "NVDA")).rejects.toMatchObject({ reason: "unavailable" });
  });

  it("survives a failed status read", async () => {
    const facts = await readPerp(transportFor(raw(), { "/exchange/status": () => new Response("x", { status: 500 }) }), "NVDA");
    expect(facts.exchange).toBeNull();
  });
});
