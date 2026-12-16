"use client";

import { useEffect, useRef, useState } from "react";
import type { AccountHealth } from "@fathom/markets/phoenix-account";

const usd = (v: number, digits = 2) => (v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type State = { status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "ready"; account: AccountHealth };

const failures: Record<number, string> = {
  400: "That is not a valid Solana address.",
  404: "The venue has no record for this address.",
  429: "Too many reads. Try again in a minute.",
};

/** Mainnet only. The address leaves Fathom for the venue's public API only when the button is pressed. */
export function PhoenixAccount({ owner }: { owner: string }) {
  const [state, setState] = useState<State>({ status: "idle" });
  const controller = useRef<AbortController>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function check() {
    controller.current?.abort();
    const signal = (controller.current = new AbortController()).signal;
    setState({ status: "loading" });
    try {
      const response = await fetch("/api/phoenix/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner }),
        signal,
      });
      if (!response.ok) {
        setState({ status: "error", message: failures[response.status] ?? "Phoenix account data is unavailable right now. Nothing is shown rather than a guess." });
        return;
      }
      const account = (await response.json()) as AccountHealth;
      if (account.authority !== owner) throw Error();
      setState({ status: "ready", account });
    } catch {
      if (!signal.aborted) setState({ status: "error", message: "The Phoenix account lookup failed. Nothing is shown rather than a guess." });
    }
  }

  return (
    <section aria-label="Phoenix account" className="mt-4 rounded-xl border border-line bg-field p-4 text-sm">
      <h3 className="font-semibold">Phoenix perpetual account</h3>
      <p className="mt-1 text-xs text-ink-2">
        Read-only. Pressing the button sends this public address to Phoenix&apos;s public API. Margin and liquidation figures are the venue&apos;s own and are
        not added to your holdings above. Fathom cannot trade on Phoenix.
      </p>
      {state.status !== "ready" && (
        <button onClick={check} disabled={state.status === "loading"} className="mt-3 cursor-pointer font-semibold text-brand underline disabled:opacity-50">
          {state.status === "loading" ? "Checking…" : "Check Phoenix account"}
        </button>
      )}
      {state.status === "error" && (
        <p role="alert" className="mt-2">
          {state.message}
        </p>
      )}
      {state.status === "ready" && <Result account={state.account} onRefresh={check} />}
    </section>
  );
}

function Result({ account, onRefresh }: { account: AccountHealth; onRefresh: () => void }) {
  if (!account.registered || !account.subaccounts.length) {
    return (
      <div className="mt-3">
        <p role="status">{account.registered ? "This Phoenix account holds no collateral or positions." : "No Phoenix account exists for this address."}</p>
        <p className="mt-1 text-xs text-muted">Venue slot {account.slot}.</p>
        <button onClick={onRefresh} className="mt-2 cursor-pointer font-semibold text-brand underline">Check again</button>
      </div>
    );
  }
  return (
    <div className="mt-3 space-y-3">
      <p role="status" className="font-mono text-lg">
        {usd(account.totalEquityUsd)} <span className="text-xs font-sans text-ink-2">venue portfolio value, USD</span>
      </p>
      {account.subaccounts.map((s) => (
        <div key={s.index} className="rounded-lg border border-line p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <strong>Subaccount {s.index}</strong>
            <span>
              Venue risk state: <strong>{s.riskState}</strong> · tier {s.riskTier}
            </span>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            <Stat label="Portfolio value" value={usd(s.equityUsd)} />
            <Stat label="Effective collateral" value={usd(s.effectiveCollateralUsd)} />
            <Stat label="Withdrawable" value={usd(s.withdrawableUsd)} />
            <Stat label="Maintenance margin" value={usd(s.maintenanceMarginUsd)} note={s.usagePct === null ? "No positive collateral" : s.usagePct.toFixed(1) + "% of collateral"} />
            <Stat label="Margin buffer" value={usd(s.bufferUsd)} note="Collateral minus maintenance" />
            <Stat label="Unrealized PnL" value={signed(s.unrealizedPnlUsd)} />
            <Stat label="Unsettled funding" value={signed(s.unsettledFundingUsd)} note="Venue sign" />
            <Stat label="Initial margin" value={usd(s.initialMarginUsd)} />
          </dl>
          {s.positions.length > 0 && (
            <table className="mt-3 w-full text-left">
              <caption className="sr-only">Open positions for subaccount {s.index}</caption>
              <thead className="text-xs text-ink-2">
                <tr>
                  <th scope="col" className="py-1 font-medium">Market</th>
                  <th scope="col" className="py-1 font-medium">Side</th>
                  <th scope="col" className="py-1 font-medium">Size</th>
                  <th scope="col" className="py-1 font-medium">Entry</th>
                  <th scope="col" className="py-1 font-medium">Value</th>
                  <th scope="col" className="py-1 font-medium">Venue liquidation price</th>
                </tr>
              </thead>
              <tbody>
                {s.positions.map((p) => (
                  <tr key={p.symbol} className="border-t border-line">
                    <th scope="row" className="py-1.5 font-medium">{p.symbol}</th>
                    <td className="py-1.5">{p.side === "short" ? "Short" : "Long"}</td>
                    <td className="py-1.5 font-mono">{p.contracts === null ? p.lots + " lots" : p.contracts + " contracts"}</td>
                    <td className="py-1.5 font-mono">{usd(p.entryPriceUsd)}</td>
                    <td className="py-1.5 font-mono">{usd(p.valueUsd)}</td>
                    <td className="py-1.5 font-mono">{p.liquidationPriceUsd === null ? "None reported" : usd(p.liquidationPriceUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {s.omittedPositions > 0 && <p className="mt-2 text-xs text-muted">{s.omittedPositions} smaller positions are not listed.</p>}
        </div>
      ))}
      {account.omittedSubaccounts > 0 && <p className="text-xs text-muted">{account.omittedSubaccounts} more subaccounts are not listed.</p>}
      <p className="text-xs text-muted">
        Phoenix public API · venue slot {account.slot} · Account health is cross margin and depends on every position and order, so a liquidation price
        is shown only when the venue reports one.
      </p>
      <button onClick={onRefresh} className="cursor-pointer font-semibold text-brand underline">Refresh</button>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className="font-mono">{value}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}
