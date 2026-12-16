import { expect, it } from "vitest";
import { valueHoldings, STABLE_MINTS } from "./valuation";

const now = Date.UTC(2026, 11, 16, 3);
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const USDC = Object.keys(STABLE_MINTS).find((m) => STABLE_MINTS[m] === "USDC")!;
const base = { network: "mainnet" as const, now, sol: "2", solPrice: { usd: 55, observedAt: iso(60_000) }, tokens: [], prices: {} };

it("values SOL and priced tokens, weights them, and separates cash", () => {
  const out = valueHoldings({
    ...base,
    tokens: [{ mint: USDC, amount: "45.5", program: "SPL" }, { mint: "MintA", amount: "10", program: "SPL" }],
    prices: { [USDC]: { usd: 1, observedAt: iso(120_000) }, MintA: { usd: 4.5, observedAt: iso(30_000) } },
  });
  expect(out.status).toBe("priced");
  if (out.status !== "priced") return;
  expect(out.total).toBe("200.50");
  expect(out.cash).toBe("45.50");
  expect(out.solValue).toBe("110.00");
  expect(out.rows.map((r) => [r.symbol ?? r.mint, r.usd, r.weight])).toEqual([
    ["SOL", "110.00", "54.9"], ["USDC", "45.50", "22.7"], ["MintA", "45.00", "22.4"],
  ]);
  expect(out.unpriced).toBe(0);
});

it("leaves tokens without a price or with a stale price out of the total", () => {
  const out = valueHoldings({
    ...base,
    tokens: [{ mint: "NoPrice", amount: "5", program: "SPL" }, { mint: "Old", amount: "5", program: "SPL" }],
    prices: { Old: { usd: 9, observedAt: iso(3 * 3_600_000) } },
  });
  if (out.status !== "priced") throw Error("expected priced");
  expect(out.total).toBe("110.00");
  expect(out.unpriced).toBe(2);
  expect(out.rows.find((r) => r.mint === "NoPrice")).toMatchObject({ usd: null, weight: null, note: "No market price" });
  expect(out.rows.find((r) => r.mint === "Old")).toMatchObject({ usd: null, note: "Price older than an hour" });
});

it("hides zero balances and reports an unavailable SOL price instead of guessing", () => {
  const zero = valueHoldings({ ...base, tokens: [{ mint: "Z", amount: "0", program: "SPL" }] });
  if (zero.status !== "priced") throw Error("expected priced");
  expect(zero.rows).toHaveLength(1);
  const none = valueHoldings({ ...base, solPrice: null });
  if (none.status !== "priced") throw Error("expected priced");
  expect(none.rows[0]).toMatchObject({ symbol: "SOL", usd: null, note: "No market price" });
  expect(none.total).toBe("0.00");
  expect(none.solValue).toBeNull();
});

it("gives devnet holdings no market value at all", () => {
  const out = valueHoldings({ ...base, network: "devnet", tokens: [{ mint: USDC, amount: "9", program: "SPL" }],
    prices: { [USDC]: { usd: 1, observedAt: iso(0) } } });
  expect(out).toEqual({ status: "no-market", reason: "Devnet assets have no market value." });
});

it("rejects malformed amounts and prices", () => {
  expect(() => valueHoldings({ ...base, sol: "abc" })).toThrow();
  expect(() => valueHoldings({ ...base, solPrice: { usd: -1, observedAt: iso(0) } })).toThrow();
  expect(() => valueHoldings({ ...base, tokens: [{ mint: "A", amount: "1", program: "SPL" }], prices: { A: { usd: Number.NaN, observedAt: iso(0) } } })).toThrow();
});
