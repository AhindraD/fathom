"use client";

import { useState } from "react";
import Link from "next/link";
import { stress } from "@fathom/portfolio";
import { samplePortfolio } from "@/lib/fixtures/portfolio";

export function Risk({ compact = false }: { compact?: boolean }) {
  const { holding, cash } = samplePortfolio(14);
  const [buy, setBuy] = useState(100);
  const [shock, setShock] = useState(-10);
  const [limit, setLimit] = useState(60);
  const comparison = stress(holding, cash, buy, shock, limit);
  return (
    <section aria-label="SOL stress test" className="mb-6 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-xl font-semibold">What if SOL moves?</h2>
      <p className="mt-2 text-sm text-ink-2">
        Illustrated account · Dec 15, 2026 UTC · $292 SOL and $297 cash. Assumes stable USDC and a 0.1% purchase fee. No
        slippage or network costs.
      </p>
      <div className="my-5 grid gap-4 sm:grid-cols-3">
        <label className="text-sm">
          Buy · ${buy}
          <input
            className="mt-2 block w-full accent-brand"
            type="range"
            min="0"
            max="300"
            step="5"
            value={buy}
            onChange={(e) => setBuy(+e.target.value)}
          />
        </label>
        <label className="text-sm">
          SOL move · {shock}%
          <input
            className="mt-2 block w-full accent-brand"
            type="range"
            min="-100"
            max="100"
            value={shock}
            onChange={(e) => setShock(+e.target.value)}
          />
        </label>
        <label className="text-sm">
          Weight limit · {limit}%
          <input
            className="mt-2 block w-full accent-brand"
            type="range"
            min="0"
            max="100"
            value={limit}
            onChange={(e) => setLimit(+e.target.value)}
          />
        </label>
      </div>
      {comparison ? (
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
                <div
                  className={"h-full rounded-full " + (s.breach ? "bg-loss" : "bg-brand")}
                  style={{ width: s.weight + "%" }}
                />
              </div>
              <p className="text-sm text-ink-2">
                {s.breach
                  ? "Above your limit. Compare a smaller amount or no purchase."
                  : "Within your weight limit."}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p role="alert">Insufficient cash including fees. Reduce the purchase.</p>
      )}
      {compact && (
        <Link href="/simulator" className="mt-4 inline-block text-sm font-semibold text-brand underline">
          Open simulator
        </Link>
      )}
    </section>
  );
}
