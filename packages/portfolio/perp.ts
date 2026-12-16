/**
 * CP-17a. Pure perpetual margin arithmetic for simulations. The rules were checked against public Phoenix account
 * reads (see fixtures/venue-margin-parity.json): initial margin is notional over the market's first-tier maximum
 * leverage, maintenance margin is that times the venue's maintenance factor, equity is collateral plus unsettled
 * funding plus unrealized PnL, and a single isolated position is liquidated where equity meets maintenance margin.
 * The venue's own figures stay authoritative. Positions beyond the first leverage tier are refused, not guessed.
 */

export type MarginMarket = {
  symbol: string;
  /** Maximum leverage of the first tier, for example 20. */
  maxLeverage: number;
  /** Largest absolute size in contracts that the first tier covers. */
  maxLeverageSize: number;
  /** Maintenance margin as a fraction of initial margin, for example 0.5. */
  maintenanceFactor: number;
};
export type Leg = { market: MarginMarket; /** Signed contracts. Negative is short. */ size: number; entry: number };
export type Account = { collateral: number; unsettledFunding: number; legs: Leg[] };

export class MarginError extends Error {
  constructor(readonly reason: "beyond-first-tier" | "invalid-input", message: string) {
    super(message);
  }
}

const finite = (...values: number[]) => values.every(Number.isFinite);

export function requirement(market: MarginMarket, size: number, price: number) {
  if (!finite(size, price) || price <= 0) throw new MarginError("invalid-input", "Size and price must be finite and the price positive.");
  if (Math.abs(size) > market.maxLeverageSize) {
    throw new MarginError("beyond-first-tier", `${market.symbol} size is beyond the first leverage tier, whose margin rule is not modeled.`);
  }
  const initial = (Math.abs(size) * price) / market.maxLeverage;
  return { initial, maintenance: initial * market.maintenanceFactor };
}

export type Health = {
  unrealizedPnl: number;
  equity: number;
  initial: number;
  maintenance: number;
  /** Equity minus maintenance margin. At or below zero the venue can liquidate. */
  buffer: number;
  /** Maintenance margin as a percent of equity. Null when equity is not positive. */
  usagePct: number | null;
  belowMaintenance: boolean;
};

export function evaluate(account: Account, marks: number[]): Health {
  if (marks.length !== account.legs.length) throw new MarginError("invalid-input", "One mark per position is required.");
  if (!finite(account.collateral, account.unsettledFunding)) throw new MarginError("invalid-input", "Collateral and funding must be finite.");
  let unrealizedPnl = 0;
  let initial = 0;
  let maintenance = 0;
  account.legs.forEach((leg, i) => {
    if (!finite(leg.entry) || leg.entry <= 0) throw new MarginError("invalid-input", "Entry prices must be positive.");
    const need = requirement(leg.market, leg.size, marks[i]);
    initial += need.initial;
    maintenance += need.maintenance;
    unrealizedPnl += leg.size * (marks[i] - leg.entry);
  });
  const equity = account.collateral + account.unsettledFunding + unrealizedPnl;
  return {
    unrealizedPnl, equity, initial, maintenance,
    buffer: equity - maintenance,
    usagePct: equity > 0 ? (maintenance / equity) * 100 : null,
    belowMaintenance: equity <= maintenance,
  };
}

/** Price at which a lone position's equity meets its maintenance margin. Null when no positive price does. */
export function isolatedLiquidationPrice(account: Account): number | null {
  if (account.legs.length !== 1) throw new MarginError("invalid-input", "An isolated liquidation price needs exactly one position.");
  const { market, size, entry } = account.legs[0];
  const rate = market.maintenanceFactor / market.maxLeverage;
  const price = (size * entry - (account.collateral + account.unsettledFunding)) / (size * (1 + (size > 0 ? -rate : rate)));
  return Number.isFinite(price) && price > 0 ? price : null;
}

/** Uniform moves of every mark, as fractions, for example -0.1. */
export function stress(account: Account, marks: number[], shocks: number[]) {
  return shocks.map((shock) => ({ shock, health: evaluate(account, marks.map((m) => m * (1 + shock))) }));
}

/**
 * The uniform move of all marks at which the buffer reaches zero. Buffer is linear in the move, so the root is exact.
 * Returns null when no move above -100 percent reaches it.
 */
export function uniformLiquidationMove(account: Account, marks: number[]): number | null {
  const now = evaluate(account, marks);
  const slope = account.legs.reduce((sum, leg, i) => {
    const r = leg.market.maintenanceFactor / leg.market.maxLeverage;
    return sum + leg.size * marks[i] - Math.abs(leg.size) * marks[i] * r;
  }, 0);
  if (slope === 0) return null;
  const move = -now.buffer / slope;
  return Number.isFinite(move) && move > -1 ? move : null;
}

/** Funding for holding one day at an hourly rate in percent. Positive rates make longs pay. Negative result: paid. */
export function fundingPerDay(size: number, price: number, hourlyPct: number) {
  return -size * price * (hourlyPct / 100) * 24;
}

export type OpenInput = {
  collateral: number;
  market: MarginMarket;
  side: "long" | "short";
  requestedUsd: number;
  /** Average price and notional the book would fill for this order. Null when there is no depth. */
  fill: { average: number; filledUsd: number } | null;
  mark: number;
  takerFee: number;
  hourlyFundingPct: number;
};
export type OpenResult =
  | { ok: false; reason: "no-depth" | "beyond-first-tier" | "invalid-input" }
  | {
      ok: true;
      side: "long" | "short";
      contracts: number;
      filledUsd: number;
      requestedUsd: number;
      partial: boolean;
      entry: number;
      fee: number;
      initialMargin: number;
      maintenanceMargin: number;
      /** Collateral after the estimated fee, less initial margin. Negative means the venue would refuse the order. */
      freeCollateral: number;
      accepted: boolean;
      liquidationPrice: number | null;
      health: Health;
      /** The simulated account after the fee, for stress tests. */
      account: Account;
      fundingPerDay: number;
    };

/** Paper entry: fill from book depth, charge the taker fee to collateral, then check initial margin. */
export function simulateOpen(input: OpenInput): OpenResult {
  if (![input.collateral, input.requestedUsd, input.mark, input.takerFee, input.hourlyFundingPct].every(Number.isFinite) || input.collateral < 0 || input.requestedUsd <= 0 || input.mark <= 0) {
    return { ok: false, reason: "invalid-input" };
  }
  if (!input.fill || input.fill.filledUsd <= 0) return { ok: false, reason: "no-depth" };
  const contracts = input.fill.filledUsd / input.fill.average;
  const size = input.side === "long" ? contracts : -contracts;
  const fee = input.fill.filledUsd * input.takerFee;
  const account: Account = { collateral: input.collateral - fee, unsettledFunding: 0, legs: [{ market: input.market, size, entry: input.fill.average }] };
  try {
    const health = evaluate(account, [input.mark]);
    const free = account.collateral - health.initial;
    return {
      ok: true,
      side: input.side,
      contracts,
      filledUsd: input.fill.filledUsd,
      requestedUsd: input.requestedUsd,
      partial: input.fill.filledUsd < input.requestedUsd - 1e-9,
      entry: input.fill.average,
      fee,
      initialMargin: health.initial,
      maintenanceMargin: health.maintenance,
      freeCollateral: free,
      accepted: free >= 0,
      liquidationPrice: isolatedLiquidationPrice(account),
      health,
      account,
      fundingPerDay: fundingPerDay(size, input.mark, input.hourlyFundingPct),
    };
  } catch (error) {
    if (error instanceof MarginError) return { ok: false, reason: error.reason };
    throw error;
  }
}
