"use client";

import { stress } from "@fathom/portfolio";
import { samplePortfolio } from "@/lib/fixtures/portfolio";

/** Illustrated portfolio impact for the demo review screen (same account as Portfolio). */
export function Impact({
  asset,
  amount,
  estimated,
}: {
  asset: "SOL" | "USDC";
  amount: string;
  estimated?: string;
}) {
  const model = samplePortfolio(14);
  const buy =
    asset === "USDC"
      ? Number(amount)
      : Number(estimated || "") || Number(amount) * (model.holding / model.sol);
  const comparison = Number.isFinite(buy) && buy >= 0 ? stress(model.holding, model.cash, buy, -10, 60) : null;

  return (
    <section className="mb-6 rounded-2xl border border-line bg-surface p-5" aria-label="Portfolio impact">
      <h2 className="text-xl font-semibold">Portfolio impact</h2>
      <p className="mt-2 text-sm text-ink-2">
        Illustrated account · Dec 15, 2026 UTC · $292 SOL and $297 cash.{" "}
        {asset === "USDC"
          ? `Assumes deploying $${Number.isFinite(buy) ? buy.toFixed(2) : "—"} into SOL.`
          : `Assumes redeploying ~$${Number.isFinite(buy) ? buy.toFixed(2) : "—"} of SOL proceeds into SOL exposure.`}{" "}
        Shock −10%. Not a live wallet prediction.
      </p>
      {!comparison ? (
        <p role="status" className="mt-4 text-sm text-ink-2">
          Enter a positive amount within illustrated cash to compare impact.
        </p>
      ) : (
        <div aria-live="polite" className="mt-4 grid gap-3 sm:grid-cols-2">
          {[comparison.baseline, comparison.proposed].map((s, i) => (
            <div key={i} className="rounded-xl border border-line bg-field p-4">
              <h3 className="font-semibold">{i ? "After this notional" : "No change"}</h3>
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
                {s.breach ? "Above the 60% weight limit." : "Within the 60% weight limit."}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
