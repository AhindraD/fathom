"use client";

import { useState, type FormEvent } from "react";

type Result = {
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
  freeCollateral: number;
  accepted: boolean;
  liquidationPrice: number | null;
  uniformLiquidationMove: number | null;
  fundingPerDay: number;
  mark: number;
  slippageBps: number | null;
  maxLeverage: number;
  health: { equity: number; usagePct: number | null };
  stress: { shock: number; equity: number; buffer: number; belowMaintenance: boolean }[];
  observedAt: string;
};
type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "refused"; message: string }
  | { status: "ready"; result: Result };

const usd = (v: number, digits = 2) => (v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const refusals: Record<string, string> = {
  "no-depth": "The order book has no depth for this order, so nothing is modeled.",
  "beyond-first-tier": "This size is beyond the first leverage tier, whose margin rule is not modeled.",
  "invalid-input": "Those inputs cannot be modeled.",
};

export function PerpSimulator() {
  const [side, setSide] = useState<"long" | "short">("long");
  const [notional, setNotional] = useState("1000");
  const [collateral, setCollateral] = useState("200");
  const [state, setState] = useState<State>({ status: "idle" });

  async function run(event: FormEvent) {
    event.preventDefault();
    setState({ status: "loading" });
    try {
      const response = await fetch("/api/simulate/perp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ side, notionalUsd: Number(notional), collateralUsd: Number(collateral) }),
      });
      const body = await response.json().catch(() => null);
      if (response.status === 409) {
        setState({ status: "refused", message: body?.error === "venue-closed" ? "The venue reports this market is not active, so nothing is modeled." : "The venue feed is stale or out of sync, so no new exposure is modeled." });
      } else if (response.status === 400) {
        setState({ status: "refused", message: "Enter a positive order size and a collateral amount that are not too large." });
      } else if (!response.ok) {
        setState({ status: "error", message: "The simulation is unavailable right now. Nothing is shown rather than a guess." });
      } else if (body?.ok === false) {
        setState({ status: "refused", message: refusals[body.reason] ?? "This order cannot be modeled." });
      } else {
        setState({ status: "ready", result: body as Result });
      }
    } catch {
      setState({ status: "error", message: "The network request failed. Nothing is shown rather than a guess." });
    }
  }

  const field = "mt-1 w-full rounded-lg border border-line bg-field p-2 font-mono text-sm text-ink";
  return (
    <section aria-label="Paper perpetual simulation" className="mt-6 rounded-xl border border-line bg-sunken p-4">
      <h3 className="text-sm font-semibold">Simulate a paper position</h3>
      <p className="mt-1 text-xs text-ink-2">
        Fills against the live book above, then applies the venue&apos;s margin rule. Nothing is signed or sent, and the venue&apos;s own figures govern.
      </p>
      <form onSubmit={run} className="mt-3 grid gap-3 sm:grid-cols-4 sm:items-end">
        <label className="text-xs text-ink-2">
          Side
          <select className={field} value={side} onChange={(e) => setSide(e.target.value as "long" | "short")}>
            <option value="long">Long</option>
            <option value="short">Short</option>
          </select>
        </label>
        <label className="text-xs text-ink-2">
          Order size · USD
          <input className={field} inputMode="decimal" value={notional} onChange={(e) => setNotional(e.target.value)} />
        </label>
        <label className="text-xs text-ink-2">
          Collateral · USD
          <input className={field} inputMode="decimal" value={collateral} onChange={(e) => setCollateral(e.target.value)} />
        </label>
        <button disabled={state.status === "loading"} className="cursor-pointer rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-canvas disabled:opacity-50">
          {state.status === "loading" ? "Simulating…" : "Simulate"}
        </button>
      </form>
      {(state.status === "refused" || state.status === "error") && (
        <p role="alert" className="mt-3 text-sm">
          {state.message}
        </p>
      )}
      {state.status === "ready" && <Outcome result={state.result} />}
    </section>
  );
}

function Outcome({ result: r }: { result: Result }) {
  return (
    <div className="mt-4 space-y-3 text-sm">
      <p role="status" className="font-semibold">
        {r.accepted ? "Modeled: the order passes the initial margin check." : `Modeled refusal: collateral after the fee is ${usd(-r.freeCollateral)} short of initial margin.`}
      </p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
        <Stat label={r.side === "long" ? "Buys" : "Sells"} value={`${r.contracts.toFixed(3)} contracts`} note={`at ${usd(r.entry)}${r.slippageBps === null ? "" : `, ${r.slippageBps.toFixed(1)} bps slippage`}`} />
        <Stat label="Taker fee (estimate)" value={usd(r.fee)} note="Taken from collateral" />
        <Stat label="Initial margin" value={usd(r.initialMargin)} note={`Notional over ${r.maxLeverage}x`} />
        <Stat label="Maintenance margin" value={usd(r.maintenanceMargin)} note={r.health.usagePct === null ? "Equity not positive" : r.health.usagePct.toFixed(1) + "% of equity"} />
        <Stat label="Free collateral" value={usd(r.freeCollateral)} note="After fee and initial margin" />
        <Stat label="Modeled liquidation price" value={r.liquidationPrice === null ? "None above zero" : usd(r.liquidationPrice)} note="Single position, venue rule" />
        <Stat label="Move to liquidation" value={r.uniformLiquidationMove === null ? "None" : (r.uniformLiquidationMove > 0 ? "+" : "") + (r.uniformLiquidationMove * 100).toFixed(1) + "%"} note={`From mark ${usd(r.mark)}`} />
        <Stat label="Funding per day" value={signed(r.fundingPerDay)} note={r.fundingPerDay < 0 ? "Paid at the current rate" : r.fundingPerDay > 0 ? "Received at the current rate" : "None"} />
      </dl>
      {r.partial && (
        <p>
          Partial fill: the book fills {usd(r.filledUsd)} of the {usd(r.requestedUsd)} requested, and the position is sized to what fills.
        </p>
      )}
      <table className="w-full text-left">
        <caption className="sr-only">Equity and margin buffer if the mark moves by the stated percent</caption>
        <thead className="text-xs text-ink-2">
          <tr>
            <th scope="col" className="py-1 font-medium">Mark moves</th>
            <th scope="col" className="py-1 font-medium">Equity</th>
            <th scope="col" className="py-1 font-medium">Buffer over maintenance</th>
            <th scope="col" className="py-1 font-medium">State</th>
          </tr>
        </thead>
        <tbody>
          {r.stress.map((row) => (
            <tr key={row.shock} className="border-t border-line">
              <th scope="row" className="py-1.5 font-mono font-normal">{(row.shock > 0 ? "+" : "") + Math.round(row.shock * 100)}%</th>
              <td className="py-1.5 font-mono">{usd(row.equity)}</td>
              <td className="py-1.5 font-mono">{usd(row.buffer)}</td>
              <td className="py-1.5">{row.belowMaintenance ? "At or below maintenance" : "Above maintenance"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted">
        Margin rule: initial margin is notional over the first-tier leverage and maintenance is the venue&apos;s factor of that, checked against public Phoenix account reads. Funding is not charged into equity above. Observed {new Date(r.observedAt).toUTCString()}.
      </p>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className="mt-0.5 font-mono">{value}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}
