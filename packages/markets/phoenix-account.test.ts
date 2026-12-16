import { describe, expect, it } from "vitest";
import fixture from "./fixtures/phoenix-trader.json";
import { readAccount, summarize } from "./phoenix-account";

const AUTHORITY = fixture.authority;
const raw = () => structuredClone(fixture) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function transport(state: unknown, overrides: Record<string, () => Response> = {}, seen: string[] = []): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const path = String(input).replace("https://perp-api.phoenix.trade", "");
    seen.push(path);
    for (const [needle, make] of Object.entries(overrides)) if (path.includes(needle)) return make();
    if (path.startsWith("/v1/trader/state/")) return Response.json(state);
    const symbol = path.split("/").pop();
    return Response.json({ symbol, baseLotsDecimals: symbol === "NVDA" ? 3 : 2 });
  }) as typeof fetch;
}

describe("summarize", () => {
  const out = summarize(raw(), { NVDA: 3 });

  it("lists only subaccounts that hold something and sums venue equity", () => {
    expect(out.registered).toBe(true);
    expect(out.subaccounts.map((s) => s.index)).toEqual([1]);
    expect(out.totalEquityUsd).toBeCloseTo(495.5);
  });

  it("keeps venue figures and adds only subtraction", () => {
    const [s] = out.subaccounts;
    expect(s.effectiveCollateralUsd).toBe(500);
    expect(s.maintenanceMarginUsd).toBe(120);
    expect(s.bufferUsd).toBe(380);
    expect(s.usagePct).toBeCloseTo(24);
    expect(s.withdrawableUsd).toBe(350);
    expect(s.unrealizedPnlUsd).toBeCloseTo(-4.5);
    expect(s.riskState).toBe("healthy");
  });

  it("reads side from the sign, sizes from lots and the venue's own liquidation price", () => {
    const [s] = out.subaccounts;
    expect(s.positions.map((p) => p.symbol)).toEqual(["SOL", "NVDA"]);
    const nvda = s.positions[1];
    expect(nvda).toMatchObject({ side: "short", lots: 2500, entryPriceUsd: 121.5, valueUsd: 300.5, liquidationPriceUsd: 188.4 });
    expect(nvda.contracts).toBeCloseTo(2.5);
    const sol = s.positions[0];
    expect(sol).toMatchObject({ side: "long", contracts: null, liquidationPriceUsd: null });
  });

  it("does not report usage when collateral is not positive", () => {
    const bad = raw();
    bad.snapshot.subaccounts[1].margin.effectiveCollateral = { value: -1000000, decimals: 6, ui: "-1.000000" };
    const [s] = summarize(bad).subaccounts;
    expect(s.usagePct).toBeNull();
    expect(s.bufferUsd).toBeLessThan(0);
  });

  it("treats an unregistered authority as having no account", () => {
    const empty = { authority: AUTHORITY, slot: 1, snapshot: { capabilities: { state: "uninitialized" }, subaccounts: [] } };
    expect(summarize(empty)).toMatchObject({ registered: false, subaccounts: [], totalEquityUsd: 0 });
  });

  it("accepts a subaccount without a positions list and caps long lists", () => {
    const wide = raw();
    const sub = wide.snapshot.subaccounts[1];
    delete wide.snapshot.subaccounts[0].positions;
    const many = Array.from({ length: 15 }, (_, i) => ({ symbol: "M" + i, basePositionLots: "1", entryPriceUsd: "1" }));
    sub.positions = many;
    for (const m of many) sub.margin.positions[m.symbol] = { positionValue: { value: 1_000_000 + Number(m.symbol.slice(1)), decimals: 6, ui: "1" }, maintenanceMargin: { value: 0, decimals: 6, ui: "0" }, liquidationPrice: { value: 0, decimals: 6, ui: "0" } };
    const [s] = summarize(wide).subaccounts;
    expect(s.positions).toHaveLength(12);
    expect(s.omittedPositions).toBe(3);
    expect(s.positions[0].valueUsd).toBeGreaterThanOrEqual(s.positions[11].valueUsd);
  });

  it("rejects a malformed amount instead of guessing", () => {
    const bad = raw();
    bad.snapshot.subaccounts[1].margin.portfolioValue = { value: "x", decimals: 6, ui: "?" };
    expect(() => summarize(bad)).toThrow();
  });
});

describe("readAccount", () => {
  it("reads state and market lot sizes only for open positions", async () => {
    const seen: string[] = [];
    const out = await readAccount(transport(raw(), {}, seen), AUTHORITY);
    expect(out.subaccounts[0].positions.find((p) => p.symbol === "NVDA")?.contracts).toBeCloseTo(2.5);
    expect(seen.filter((p) => p.includes("/exchange/market/")).sort()).toEqual(["/v1/view/exchange/market/NVDA", "/v1/view/exchange/market/SOL"]);
  });

  it("keeps the result when a lot size read fails", async () => {
    const out = await readAccount(transport(raw(), { "/market/NVDA": () => new Response("x", { status: 500 }) }), AUTHORITY);
    expect(out.subaccounts[0].positions.find((p) => p.symbol === "NVDA")?.contracts).toBeNull();
  });

  it("rejects a bad address before any request", async () => {
    const seen: string[] = [];
    await expect(readAccount(transport(raw(), {}, seen), "not an address")).rejects.toMatchObject({ reason: "invalid" });
    await expect(readAccount(transport(raw(), {}, seen), "../../x")).rejects.toMatchObject({ reason: "invalid" });
    expect(seen).toEqual([]);
  });

  it("refuses a response for a different account", async () => {
    const other = raw();
    other.authority = "11111111111111111111111111111113";
    await expect(readAccount(transport(other), AUTHORITY)).rejects.toMatchObject({ reason: "invalid" });
  });

  it("maps unknown, outage and bad payload to distinct reasons", async () => {
    await expect(readAccount(transport(raw(), { "/trader/state/": () => new Response("{}", { status: 404 }) }), AUTHORITY)).rejects.toMatchObject({ reason: "missing" });
    await expect(readAccount(transport(raw(), { "/trader/state/": () => new Response("x", { status: 503 }) }), AUTHORITY)).rejects.toMatchObject({ reason: "unavailable" });
    await expect(readAccount(transport({ authority: AUTHORITY }), AUTHORITY)).rejects.toMatchObject({ reason: "invalid" });
    const down = (async () => { throw new Error("offline"); }) as typeof fetch;
    await expect(readAccount(down, AUTHORITY)).rejects.toMatchObject({ reason: "unavailable" });
  });
});
