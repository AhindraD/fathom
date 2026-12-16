import { Decimal } from "decimal.js";

// Mark-to-market for a wallet snapshot. Pure: prices, clock and balances are inputs. Totals count only fresh, positive prices.

export const STABLE_MINTS: Record<string, string> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC",
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BjxsKcJ: "USDT",
};
const SOL_MINT = "So11111111111111111111111111111111111111112";
const MAX_PRICE_AGE_MS = 3_600_000;

export type PriceInput = { usd: number; observedAt: string };
export type Row = {
  symbol: string | null; mint: string | null; amount: string; price: number | null;
  usd: string | null; weight: string | null; observedAt: string | null; note: string | null;
};
export type Valuation =
  | { status: "no-market"; reason: string }
  | { status: "priced"; total: string; cash: string; solValue: string | null; unpriced: number; rows: Row[] };

const amountPattern = /^(0|[1-9]\d*)(\.\d+)?$/;

function usable(price: PriceInput | null | undefined, now: number) {
  if (!price) return { ok: false as const, note: "No market price" };
  if (!Number.isFinite(price.usd) || price.usd <= 0) throw Error("Invalid price");
  const observed = Date.parse(price.observedAt);
  if (!Number.isFinite(observed)) throw Error("Invalid price time");
  if (now - observed > MAX_PRICE_AGE_MS) return { ok: false as const, note: "Price older than an hour" };
  return { ok: true as const };
}

export function valueHoldings(input: {
  network: "mainnet" | "devnet"; now: number; sol: string; solPrice: PriceInput | null;
  tokens: { mint: string; amount: string; program: string }[]; prices: Record<string, PriceInput | undefined>;
}): Valuation {
  if (input.network === "devnet") return { status: "no-market", reason: "Devnet assets have no market value." };
  if (!amountPattern.test(input.sol)) throw Error("Invalid SOL amount");
  const holdings = [
    { symbol: "SOL" as string | null, mint: null as string | null, amount: input.sol, price: input.solPrice },
    ...input.tokens
      .filter((t) => {
        if (!amountPattern.test(t.amount)) throw Error("Invalid token amount");
        return new Decimal(t.amount).gt(0);
      })
      // Wrapped SOL is SOL, so it is priced by its own mint like any token but labeled.
      .map((t) => ({ symbol: STABLE_MINTS[t.mint] ?? (t.mint === SOL_MINT ? "wSOL" : null), mint: t.mint as string | null,
        amount: t.amount, price: input.prices[t.mint] ?? null })),
  ];
  const valued = holdings.map((h) => {
    const check = usable(h.price, input.now);
    const value = check.ok ? new Decimal(h.amount).times(h.price!.usd) : null;
    return { ...h, value, note: check.ok ? null : check.note };
  });
  const total = valued.reduce((sum, h) => sum.plus(h.value ?? 0), new Decimal(0));
  const rows: Row[] = valued
    .map((h): Row => ({
      symbol: h.symbol, mint: h.mint, amount: h.amount, price: h.value ? h.price!.usd : null,
      usd: h.value ? h.value.toFixed(2) : null,
      weight: h.value && total.gt(0) ? h.value.div(total).times(100).toFixed(1) : null,
      observedAt: h.value ? h.price!.observedAt : null, note: h.note,
    }))
    .sort((a, b) => Number(b.usd ?? -1) - Number(a.usd ?? -1));
  const cash = valued.reduce((sum, h) => sum.plus(h.mint && h.mint in STABLE_MINTS && h.value ? h.value : 0), new Decimal(0));
  return {
    status: "priced", total: total.toFixed(2), cash: cash.toFixed(2),
    solValue: valued[0].value ? valued[0].value.toFixed(2) : null,
    unpriced: valued.filter((h) => !h.value).length, rows,
  };
}
