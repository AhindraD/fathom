import { z } from "zod";
import { PHOENIX_API, PhoenixError } from "./phoenix";

/**
 * CP-16b. Read-only Phoenix account health for one public wallet address (the trader authority).
 * Margin, collateral and liquidation prices are the venue's own figures. Fathom adds only subtraction
 * and sign handling on them and never derives a liquidation price from leverage.
 */

type Transport = typeof fetch;
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_SUBACCOUNTS = 10;
const MAX_POSITIONS = 12;

const money = z.object({ value: z.number(), decimals: z.int().min(0).max(18), ui: z.string() });
const marginPosition = z.object({ positionValue: money, maintenanceMargin: money, liquidationPrice: money });
const subaccount = z.object({
  subaccountIndex: z.int().nonnegative(),
  collateral: z.string().regex(/^-?\d+$/),
  margin: z.object({
    effectiveCollateral: money,
    withdrawableQuoteCollateral: money,
    unrealizedPnl: money,
    unsettledFundingOwed: money,
    portfolioValue: money,
    maintenanceMargin: money,
    initialMargin: money,
    riskState: z.string(),
    riskTier: z.string(),
    positions: z.record(z.string(), marginPosition),
  }),
  positions: z.array(z.object({ symbol: z.string(), basePositionLots: z.string().regex(/^-?\d+$/), entryPriceUsd: z.string() })).default([]),
});
const statePayload = z.object({
  authority: z.string(),
  slot: z.number().int().nonnegative(),
  snapshot: z.object({ capabilities: z.object({ state: z.string() }), subaccounts: z.array(subaccount) }),
});

const usd = (m: z.infer<typeof money>) => m.value / 10 ** m.decimals;

export type PositionHealth = {
  symbol: string;
  side: "long" | "short";
  lots: number;
  /** Contracts when the market's lot size could be read, otherwise null. */
  contracts: number | null;
  entryPriceUsd: number;
  valueUsd: number;
  maintenanceMarginUsd: number;
  liquidationPriceUsd: number | null;
};
export type SubaccountHealth = {
  index: number;
  equityUsd: number;
  effectiveCollateralUsd: number;
  withdrawableUsd: number;
  unrealizedPnlUsd: number;
  unsettledFundingUsd: number;
  maintenanceMarginUsd: number;
  initialMarginUsd: number;
  /** Effective collateral minus maintenance margin, both venue figures. */
  bufferUsd: number;
  /** Maintenance margin as a percent of effective collateral. Null when collateral is not positive. */
  usagePct: number | null;
  riskState: string;
  riskTier: string;
  /** Largest positions by notional, capped. */
  positions: PositionHealth[];
  omittedPositions: number;
};
export type AccountHealth = {
  authority: string;
  slot: number;
  state: string;
  registered: boolean;
  subaccounts: SubaccountHealth[];
  omittedSubaccounts: number;
  totalEquityUsd: number;
};

export function summarize(raw: unknown, lotDecimals: Record<string, number> = {}): AccountHealth {
  const state = statePayload.parse(raw);
  const active = state.snapshot.subaccounts.filter(
    (s) => s.positions.some((p) => BigInt(p.basePositionLots) !== 0n) || s.margin.portfolioValue.value !== 0 || BigInt(s.collateral) !== 0n,
  );
  const shown = active.slice(0, MAX_SUBACCOUNTS).map((s): SubaccountHealth => {
    const effective = usd(s.margin.effectiveCollateral);
    const maintenance = usd(s.margin.maintenanceMargin);
    const open = s.positions
      .filter((p) => BigInt(p.basePositionLots) !== 0n)
      .map((p): PositionHealth => {
        const lots = BigInt(p.basePositionLots);
        const detail = s.margin.positions[p.symbol];
        const decimals = lotDecimals[p.symbol];
        const size = Number(lots < 0n ? -lots : lots);
        const liquidation = detail ? usd(detail.liquidationPrice) : 0;
        return {
          symbol: p.symbol,
          side: lots < 0n ? "short" : "long",
          lots: size,
          contracts: decimals === undefined ? null : size * 10 ** -decimals,
          entryPriceUsd: Number(p.entryPriceUsd),
          valueUsd: detail ? Math.abs(usd(detail.positionValue)) : 0,
          maintenanceMarginUsd: detail ? usd(detail.maintenanceMargin) : 0,
          liquidationPriceUsd: liquidation > 0 ? liquidation : null,
        };
      })
      .sort((a, b) => b.valueUsd - a.valueUsd);
    const positions = open.slice(0, MAX_POSITIONS);
    return {
      index: s.subaccountIndex,
      equityUsd: usd(s.margin.portfolioValue),
      effectiveCollateralUsd: effective,
      withdrawableUsd: usd(s.margin.withdrawableQuoteCollateral),
      unrealizedPnlUsd: usd(s.margin.unrealizedPnl),
      unsettledFundingUsd: usd(s.margin.unsettledFundingOwed),
      maintenanceMarginUsd: maintenance,
      initialMarginUsd: usd(s.margin.initialMargin),
      bufferUsd: effective - maintenance,
      usagePct: effective > 0 ? (maintenance / effective) * 100 : null,
      riskState: s.margin.riskState,
      riskTier: s.margin.riskTier,
      positions,
      omittedPositions: open.length - positions.length,
    };
  });
  return {
    authority: state.authority,
    slot: state.slot,
    state: state.snapshot.capabilities.state,
    registered: state.snapshot.capabilities.state !== "uninitialized",
    subaccounts: shown,
    omittedSubaccounts: active.length - shown.length,
    totalEquityUsd: shown.reduce((sum, s) => sum + s.equityUsd, 0),
  };
}

const lotDecimalsOf = z.object({ symbol: z.string(), baseLotsDecimals: z.int().min(0).max(9) });

async function fetchJson(transport: Transport, path: string): Promise<unknown> {
  let response: Response;
  try {
    response = await transport(PHOENIX_API + path, { signal: AbortSignal.timeout(7000), cache: "no-store", redirect: "error" });
  } catch {
    throw new PhoenixError("unavailable", "The perpetual venue did not respond.");
  }
  if (response.status === 404) throw new PhoenixError("missing", "The venue has no such record.");
  if (!response.ok) throw new PhoenixError("unavailable", "The perpetual venue returned an error.");
  return response.json().catch(() => {
    throw new PhoenixError("invalid", "The venue response could not be read.");
  });
}

/** Reads the public trader state for one authority. Lot sizes are best effort and never block the result. */
export async function readAccount(transport: Transport, authority: string): Promise<AccountHealth> {
  if (!BASE58.test(authority)) throw new PhoenixError("invalid", "Not a Solana address.");
  const raw = await fetchJson(transport, `/v1/trader/state/${authority}`);
  const parsed = statePayload.safeParse(raw);
  if (!parsed.success) throw new PhoenixError("invalid", "The venue response failed validation and was discarded.");
  if (parsed.data.authority !== authority) throw new PhoenixError("invalid", "The venue returned a different account.");
  const first = summarize(raw);
  const symbols = [...new Set(first.subaccounts.flatMap((sub) => sub.positions.map((p) => p.symbol)))].filter((x) => /^[A-Z0-9]{2,12}$/.test(x)).slice(0, 12);
  const lotDecimals: Record<string, number> = {};
  await Promise.all(
    symbols.map(async (symbol) => {
      try {
        const market = lotDecimalsOf.safeParse(await fetchJson(transport, `/v1/view/exchange/market/${symbol}`));
        if (market.success && market.data.symbol === symbol) lotDecimals[symbol] = market.data.baseLotsDecimals;
      } catch {
        /* size stays in lots */
      }
    }),
  );
  try {
    return summarize(raw, lotDecimals);
  } catch {
    throw new PhoenixError("invalid", "The venue response failed validation and was discarded.");
  }
}
