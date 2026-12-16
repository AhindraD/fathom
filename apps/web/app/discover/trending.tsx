"use client";

import { useCallback, useEffect, useState } from "react";
import { ageLabel, flagText, poolFlags } from "@/lib/pools";

type Pool = {
  address: string; name: string; symbol: string | null; tokenName: string | null; tokenAddress: string | null;
  dex: string | null; price: number | null; change24h: number | null; volume24h: number | null;
  liquidity: number | null; valuation: number | null; valuationKind: "market-cap" | "fdv" | null; createdAt: string | null;
};
type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; pools: Pool[]; observedAt: string };

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const small = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 4 });
const usd = (n: number | null) => (n === null ? "—" : "$" + compact.format(n));

async function load(): Promise<State> {
  try {
    const response = await fetch("/api/onchain/trending", { cache: "no-store" });
    if (!response.ok) {
      return {
        status: "error",
        message: response.status === 429 ? "CoinGecko is rate limiting onchain requests. Try again in a minute." : "Onchain trending data is unavailable right now.",
      };
    }
    const body = (await response.json()) as { pools: Pool[]; observedAt: string };
    return { status: "ready", pools: body.pools, observedAt: body.observedAt };
  } catch {
    return { status: "error", message: "Onchain trending data is unavailable right now." };
  }
}

export function Trending() {
  const [state, setState] = useState<State>({ status: "loading" });
  const retry = useCallback(() => {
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

  return (
    <section aria-labelledby="trending-title" className="mt-6 rounded-2xl border border-line bg-surface p-5">
      <h2 id="trending-title" className="text-lg font-semibold">
        Trending on Solana right now
      </h2>
      <p className="mt-1 text-xs text-ink-2">
        Onchain DEX pools, 24 hours. These tokens are not vetted. A trending price is not a recommendation, and thin liquidity
        makes it hard to exit.
      </p>
      {state.status === "loading" && (
        <p role="status" className="py-6 text-sm text-ink-2">
          Loading onchain pools…
        </p>
      )}
      {state.status === "error" && (
        <div role="alert" className="py-4 text-sm">
          {state.message}{" "}
          <button className="ml-2 cursor-pointer rounded-lg border border-line px-3 py-1 font-semibold" onClick={retry}>
            Retry
          </button>
        </div>
      )}
      {state.status === "ready" && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-right text-xs">
            <caption className="sr-only">Trending Solana pools with price, 24 hour change, volume, liquidity and warnings</caption>
            <thead>
              <tr className="text-muted">
                <th className="text-left font-medium">Pool</th>
                <th className="font-medium">USD</th>
                <th className="font-medium">24H</th>
                <th className="font-medium">Volume</th>
                <th className="font-medium">Liquidity</th>
                <th className="text-left font-medium pl-3">Notes</th>
              </tr>
            </thead>
            <tbody>
              {state.pools.map((pool) => {
                const now = Date.parse(state.observedAt);
                const flags = poolFlags(pool, now);
                return (
                  <tr key={pool.address} className="border-t border-line/50 align-top">
                    <th scope="row" className="py-3 text-left font-normal">
                      <span className="font-bold">{pool.symbol ?? pool.name}</span>
                      <span className="block text-muted">
                        {pool.name}
                        {pool.dex ? ` · ${pool.dex}` : ""}
                      </span>
                    </th>
                    <td className="py-3 font-mono">{pool.price === null ? "—" : small.format(pool.price)}</td>
                    <td className={"py-3 font-mono " + (pool.change24h === null ? "" : pool.change24h >= 0 ? "text-gain" : "text-loss")}>
                      {pool.change24h === null ? "—" : (pool.change24h > 0 ? "+" : "") + pool.change24h.toFixed(1) + "%"}
                    </td>
                    <td className="py-3 font-mono">{usd(pool.volume24h)}</td>
                    <td className="py-3 font-mono">{usd(pool.liquidity)}</td>
                    <td className="py-3 pl-3 text-left">
                      <span className="text-muted">{ageLabel(pool.createdAt, now)}</span>
                      {flags
                        .filter((f) => f !== "unknown-age")
                        .map((f) => (
                          <span key={f} className="ml-2 rounded-md bg-field px-1.5 py-0.5 font-semibold text-loss">
                            {flagText[f]}
                          </span>
                        ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!state.pools.length && <p className="py-4 text-sm text-ink-2">No trending pools were returned.</p>}
          <p className="mt-3 text-xs text-ink-2">
            Updated {new Date(state.observedAt).toUTCString()} · Onchain data by CoinGecko (GeckoTerminal) · Cached up to a minute
          </p>
        </div>
      )}
    </section>
  );
}
