"use client";

import { useState } from "react";
import { stress } from "@fathom/portfolio";

const field = "mt-2 block w-full rounded-lg border border-line bg-field p-2 text-ink";

/** Stress test on amounts the user supplies or a priced wallet provides. There is no built-in account. */
export function Risk({ initial, initialBuy }: { initial?: { holding: number; cash: number }; initialBuy?: number }) {
  const [holding, setHolding] = useState(initial ? String(initial.holding) : "");
  const [cash, setCash] = useState(initial ? String(initial.cash) : "");
  const [buy, setBuy] = useState(initialBuy !== undefined && Number.isFinite(initialBuy) ? Math.min(300, Math.max(0, Math.round(initialBuy / 5) * 5)) : 100);
  const [shock, setShock] = useState(-10);
  const [limit, setLimit] = useState(60);
  const entered = holding.trim() !== "" && cash.trim() !== "";
  const comparison = entered ? stress(Number(holding), Number(cash), buy, shock, limit) : null;
  return (
    <section aria-label="SOL stress test" className="mt-6 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-xl font-semibold">What if SOL moves?</h2>
      <p className="mt-2 text-sm text-ink-2">
        {initial
          ? "Starts from this wallet's priced SOL and stablecoin cash. Edit either amount to try another mix."
          : "Enter your SOL value and cash in USD."}{" "}
        Assumes stable USDC and a 0.1% purchase fee. No slippage or network costs.
      </p>
      <div className="my-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          SOL held · USD
          <input className={field} type="number" min="0" step="any" inputMode="decimal" value={holding} onChange={(e) => setHolding(e.target.value)} />
        </label>
        <label className="text-sm">
          Cash · USD
          <input className={field} type="number" min="0" step="any" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} />
        </label>
      </div>
      <div className="my-5 grid gap-4 sm:grid-cols-3">
        <label className="text-sm">
          Buy · ${buy}
          <input className="mt-2 block w-full accent-brand" type="range" min="0" max="300" step="5" value={buy} onChange={(e) => setBuy(+e.target.value)} />
        </label>
        <label className="text-sm">
          SOL move · {shock}%
          <input className="mt-2 block w-full accent-brand" type="range" min="-100" max="100" value={shock} onChange={(e) => setShock(+e.target.value)} />
        </label>
        <label className="text-sm">
          Weight limit · {limit}%
          <input className="mt-2 block w-full accent-brand" type="range" min="0" max="100" value={limit} onChange={(e) => setLimit(+e.target.value)} />
        </label>
      </div>
      {!entered ? (
        <p role="status" className="text-sm text-ink-2">
          Enter both amounts to compare outcomes.
        </p>
      ) : comparison ? (
        <div aria-live="polite" className="grid gap-3 sm:grid-cols-2">
          {[comparison.baseline, comparison.proposed].map((s, i) => (
            <div key={i} className="rounded-xl border border-line bg-field p-4">
              <h3 className="font-semibold">{i ? "After purchase" : "No change"}</h3>
              <p className="my-2 font-mono text-2xl">${s.stressed}</p>
              <p className="text-sm text-ink-2">
                Move {s.change} USD · Fee ${s.cost}
              </p>
              <p className="mt-3 text-sm">SOL weight before shock · {s.weight}%</p>
              <div className="my-2 h-2 rounded-full bg-sunken">
                <div className={"h-full rounded-full " + (s.breach ? "bg-loss" : "bg-brand")} style={{ width: s.weight + "%" }} />
              </div>
              <p className="text-sm text-ink-2">
                {s.breach ? "Above your limit. Compare a smaller amount or no purchase." : "Within your weight limit."}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p role="alert">Amounts must be valid, with enough cash for the purchase and its fee. Reduce the purchase.</p>
      )}
    </section>
  );
}
