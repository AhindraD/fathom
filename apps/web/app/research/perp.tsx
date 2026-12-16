"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { PerpSimulator } from "./perp-simulator";

type Impact = { filled: boolean; average: number | null; slippageBps: number | null; notionalFilled: number };
export type Perp = {
  observedAt: string;
  network: "mainnet";
  symbol: string;
  unit: string;
  session: "regular" | "closed";
  lastClose: string;
  health: { status: "fresh" | "stale" | "gap"; ageMs: number; reason: string | null };
  market: {
    status: string;
    afterHours: boolean;
    nextTransition: string | null;
    exchange: { running: string; gated: boolean; withdrawals: boolean } | null;
    markPrice: number;
    oraclePrice: number;
    openInterest: number;
    openInterestCap: number;
    dayVolumeUsd: number;
    takerFee: number;
    makerFee: number;
    maxLeverage: number;
    maxLeverageSize: number;
    lotSize: number;
    isolatedOnly: boolean;
    statsAt: string;
  };
  funding: {
    hourlyPct: number;
    eightHourPct: number;
    annualizedPct: number;
    carry: { payer: "longs" | "shorts" | "none"; perDayPctOfNotional: number; per1000Usd: number };
    recent: { at: string; ratePct: number }[];
  };
  book: { bestBid: number | null; bestAsk: number | null; impact: Record<"buy1000" | "sell1000" | "buy10000" | "sell10000", Impact> };
  reference: { price: number; observedAt: string; quality: "fresh" | "stale" } | null;
  referenceConfigured: boolean;
  comparison: { ok: true; vsReferencePct: number; vsIndexPct: number; basis: "regular" | "closed" } | { ok: false; reason: "no-reference" | "venue-closed" | "feed-gap" };
  executable: false;
};
type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; perp: Perp };
type Value = { state: State; refresh: () => void };

async function load(): Promise<State> {
  try {
    const response = await fetch("/api/research/perp", { cache: "no-store" });
    if (!response.ok) {
      return { status: "error", message: "The perpetual venue is unavailable right now. No mark or funding rate is shown rather than a guess." };
    }
    return { status: "ready", perp: (await response.json()) as Perp };
  } catch {
    return { status: "error", message: "The network request failed. No mark or funding rate is shown rather than a guess." };
  }
}

const Context = createContext<Value | null>(null);

export function PerpProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const refresh = useCallback(() => {
    setState({ status: "loading" });
    void load().then(setState);
  }, []);
  useEffect(() => {
    let live = true;
    void load().then((next) => live && setState(next));
    return () => {
      live = false;
    };
  }, []);
  return <Context.Provider value={{ state, refresh }}>{children}</Context.Provider>;
}

function usePerp() {
  const value = useContext(Context);
  if (!value) throw new Error("PerpProvider is missing");
  return value;
}

const usd = (v: number, digits = 2) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (v: number, digits = 2) => (v > 0 ? "+" : "") + v.toFixed(digits);
const utc = (iso: string) => new Date(iso).toUTCString();
const pct = (v: number, digits = 4) => v.toFixed(digits) + "%";
const withheld = {
  "feed-gap": "Withheld: the venue feed is stale or out of sync, so no comparison is made.",
  "venue-closed": "Withheld: the venue reports this market is not active.",
  "no-reference": "Withheld: no share reference price is available.",
} as const;

export function PerpCard() {
  const { state, refresh } = usePerp();
  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <p className="text-xs font-semibold tracking-wide text-sky uppercase">NVDA-PERP</p>
      <h2 className="mt-1 text-lg font-semibold">Perpetual</h2>
      {state.status === "loading" && (
        <>
          <p className="mt-5 font-mono text-2xl">—</p>
          <p role="status" className="mt-5 text-sm text-ink-2">
            Reading the perpetual venue…
          </p>
        </>
      )}
      {state.status === "error" && (
        <>
          <p className="mt-5 font-mono text-2xl">—</p>
          <p className="mt-5 text-sm font-semibold">Perpetual venue unavailable</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-2">{state.message}</p>
          <button onClick={refresh} className="mt-3 cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold">
            Retry
          </button>
        </>
      )}
      {state.status === "ready" && (
        <>
          <p className="mt-5 font-mono text-2xl">{usd(state.perp.market.markPrice)}</p>
          <p className="text-xs text-ink-2">USD per contract (one NVDA share)</p>
          <p className="mt-5 text-sm font-semibold">
            {state.perp.health.status === "fresh" ? "Venue mark, read-only" : "Venue feed " + (state.perp.health.status === "stale" ? "stale" : "out of sync")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-2">
            Phoenix · mainnet · {utc(state.perp.market.statsAt)}. Leverage and funding apply. Fathom cannot trade it.
          </p>
        </>
      )}
    </article>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className="mt-0.5 font-mono text-sm">{value}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}

export function PerpMarket() {
  const { state } = usePerp();
  if (state.status !== "ready") return null;
  const { perp } = state;
  const { market, funding, book, comparison } = perp;
  const carry = funding.carry;
  const payer = carry.payer === "longs" ? "Longs pay shorts" : carry.payer === "shorts" ? "Shorts pay longs" : "No funding payment";
  const impacts: { label: string; value: Impact }[] = [
    { label: "Buy $1,000", value: book.impact.buy1000 },
    { label: "Sell $1,000", value: book.impact.sell1000 },
    { label: "Buy $10,000", value: book.impact.buy10000 },
    { label: "Sell $10,000", value: book.impact.sell10000 },
  ];

  return (
    <section aria-label="Perpetual market" className="my-6 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Perpetual market</h2>
        <p className="text-sm font-semibold" role="status">
          NVDA-PERP · {market.status === "active" ? "Active" : market.status} · Execution unavailable
        </p>
      </div>
      <p className="mt-1 text-xs text-ink-2">
        Read-only public data from Phoenix on mainnet. {perp.unit} Phoenix limits access by region and Fathom cannot place perpetual orders.
      </p>

      {perp.health.status !== "fresh" && (
        <p role="alert" className="mt-4 rounded-xl border border-loss/40 p-3 text-sm">
          {perp.health.reason} Values below were not refreshed and no comparison is made.
        </p>
      )}

      <div className="mt-4 rounded-xl bg-sunken p-4">
        <p className="text-xs text-ink-2">Mark versus venue index</p>
        <p className="font-mono text-xl">{comparison.ok ? signed(comparison.vsIndexPct) + "%" : "—"}</p>
        <p className="mt-2 text-xs text-ink-2">Mark versus share reference</p>
        <p className="font-mono text-xl">{comparison.ok ? signed(comparison.vsReferencePct) + "%" : "—"}</p>
        <p className="mt-2 text-xs text-ink-2">
          {comparison.ok
            ? comparison.basis === "closed"
              ? `US cash market closed. The share reference is the ${utc(perp.reference?.observedAt ?? perp.lastClose)} close, so this is a change versus the last regular close and not a basis. The venue prices after hours from its own book.`
              : "Matched during the regular session against the share reference."
            : withheld[comparison.reason] + (!perp.referenceConfigured ? " The share price source (FMP) is not configured." : "")}
        </p>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
        <Stat label="Mark" value={usd(market.markPrice)} note="USD per contract" />
        <Stat label="Venue index" value={usd(market.oraclePrice)} note="Oracle price" />
        <Stat label="Best bid / ask" value={`${book.bestBid === null ? "—" : usd(book.bestBid)} / ${book.bestAsk === null ? "—" : usd(book.bestAsk)}`} />
        <Stat label="24h volume" value={usd(market.dayVolumeUsd, 0)} note="USD" />
        <Stat label="Funding, hourly" value={signed(funding.hourlyPct, 5) + "%"} note={payer} />
        <Stat label="Funding, 8 hours" value={signed(funding.eightHourPct, 4) + "%"} note="Venue quoted rate" />
        <Stat label="Funding, annualized" value={signed(funding.annualizedPct, 1) + "%"} note="Not a forecast" />
        <Stat label="Daily carry on $1,000" value={usd(Math.abs(carry.per1000Usd)) + (carry.payer === "none" ? "" : carry.payer === "longs" ? " paid by longs" : " paid by shorts")} note={pct(carry.perDayPctOfNotional, 3) + " of notional per day"} />
        <Stat label="Open interest" value={market.openInterest.toLocaleString("en-US", { maximumFractionDigits: 3 }) + " contracts"} note={`Cap ${market.openInterestCap.toLocaleString("en-US", { maximumFractionDigits: 0 })}`} />
        <Stat label="Max leverage" value={market.maxLeverage + "x"} note={`Up to ${market.maxLeverageSize.toLocaleString("en-US", { maximumFractionDigits: 0 })} contracts${market.isolatedOnly ? ", isolated only" : ", cross margin"}`} />
        <Stat label="Fees" value={`${pct(market.takerFee * 100, 3)} taker`} note={`${pct(market.makerFee * 100, 3)} maker`} />
        <Stat label="Contract size" value={`${market.lotSize} per lot`} note="Smallest order step" />
      </dl>

      <h3 className="mt-6 text-sm font-semibold">Order book depth</h3>
      <table className="mt-2 w-full text-left text-sm">
        <caption className="sr-only">Average fill price and slippage against the mid price for market orders of a given USD size</caption>
        <thead className="text-xs text-ink-2">
          <tr>
            <th scope="col" className="py-1 font-medium">Order</th>
            <th scope="col" className="py-1 font-medium">Average price</th>
            <th scope="col" className="py-1 font-medium">Slippage</th>
          </tr>
        </thead>
        <tbody>
          {impacts.map(({ label, value }) => (
            <tr key={label} className="border-t border-line">
              <th scope="row" className="py-1.5 font-medium">{label}</th>
              <td className="py-1.5 font-mono">{value.average === null ? "—" : usd(value.average)}</td>
              <td className="py-1.5 font-mono">
                {value.slippageBps === null ? "No depth" : value.slippageBps.toFixed(1) + " bps" + (value.filled ? "" : " (partial)")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="mt-6 text-sm font-semibold">Funding, last {funding.recent.length} hours</h3>
      <table className="mt-2 w-full text-left text-sm">
        <caption className="sr-only">Hourly funding rate in percent. Positive means longs paid shorts.</caption>
        <thead className="text-xs text-ink-2">
          <tr>
            <th scope="col" className="py-1 font-medium">Hour (UTC)</th>
            <th scope="col" className="py-1 font-medium">Rate</th>
          </tr>
        </thead>
        <tbody>
          {funding.recent.map((r) => (
            <tr key={r.at} className="border-t border-line">
              <th scope="row" className="py-1.5 font-mono font-normal">{r.at.slice(0, 16).replace("T", " ")}</th>
              <td className="py-1.5 font-mono">{signed(r.ratePct, 5)}%</td>
            </tr>
          ))}
        </tbody>
      </table>

      <PerpSimulator />

      <p className="mt-4 text-xs text-muted">
        Source Phoenix public REST API · Observed {utc(perp.observedAt)} · Venue statistics {utc(market.statsAt)} · A positive funding rate means longs pay shorts
        {market.nextTransition ? ` · Next session change ${utc(market.nextTransition)}` : ""}
      </p>
    </section>
  );
}
