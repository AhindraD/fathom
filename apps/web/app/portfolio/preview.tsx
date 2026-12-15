"use client";

import Link from "next/link";
import { useState } from "react";
import { samplePortfolio } from "@/lib/fixtures/portfolio";

export function Preview() {
  const [days, setDays] = useState<7 | 14>(14);
  const model = samplePortfolio(days);
  const { stats } = model;
  const min = Math.min(...stats.series);
  const span = Math.max(...stats.series) - min || 1;
  const line = stats.series
    .map((n, i) => [8 + (i * 584) / days, 142 - (128 * (n - min)) / span].join(","))
    .join(" ");
  return (
    <section aria-label="Portfolio overview" className="mb-10 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Portfolio overview</h2>
        <div className="rounded-xl bg-field p-1">
          {([7, 14] as const).map((n) => (
            <button
              className="cursor-pointer rounded-lg px-3 py-2 text-sm transition-colors aria-pressed:bg-raised aria-pressed:text-ink"
              key={n}
              aria-pressed={days === n}
              onClick={() => setDays(n)}
            >
              {n}D
            </button>
          ))}
        </div>
      </div>
      <p className="my-2 text-sm text-ink-2">
        Illustrated account · Dec 15, 2026 UTC · Independent of wallet balances
      </p>
      <div className="my-5 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ["Value", "$" + model.equity],
          ["Net gain", "$" + stats.gain],
          ["Return", stats.percent + "%"],
          ["Max drawdown", stats.drawdown + "%"],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs text-ink-2">{label}</p>
            <p className="font-mono text-xl">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-[1.5fr_1fr]">
        <div>
          <h3 className="text-sm font-semibold">Return excluding deposits · %</h3>
          <svg
            viewBox="0 0 600 155"
            className="my-3 w-full"
            role="img"
            aria-label="Time-weighted return. Daily values below."
          >
            <polygon points={"8,154 " + line + " 592,154"} fill="color-mix(in srgb, var(--color-brand) 18%, transparent)" />
            <polyline
              points={line}
              fill="none"
              stroke="var(--color-brand)"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          </svg>
          <div className="flex justify-between text-xs text-muted">
            <span>Dec {15 - days} · 0%</span>
            <span>
              Dec 15 · {stats.percent}%
            </span>
          </div>
          <p className="mt-4 text-sm text-ink-2">
            SOL benchmark {stats.benchmark}% over {days} days
          </p>
        </div>
        <div className="rounded-xl border border-line bg-field p-4 text-sm">
          <h3 className="font-semibold">Allocation</h3>
          <div className="my-4 h-3 overflow-hidden rounded-full bg-sunken">
            <div className="h-full bg-brand" style={{ width: model.solWeight + "%" }} />
          </div>
          <p>
            {model.sol} SOL · ${model.holding} · {model.solWeight}%
          </p>
          <p className="mt-2">
            {model.cash} USDC · {model.cashWeight}%
          </p>
          <p className="my-4 text-xs text-ink-2">
            All time · ${model.unrealized} unrealized · $0 realized · ${model.fees} fee
          </p>
          <Link className="font-semibold text-brand underline" href={"/discover?asset=native-sol&days=" + days}>
            Research SOL →
          </Link>
        </div>
      </div>
      <details className="mt-5 border-t border-line pt-4 text-sm">
        <summary className="cursor-pointer">Daily values and cash flows</summary>
        <p className="my-3 text-ink-2">
          Starts with $500, buys 2 SOL for $252 and pays a $1 fee. The final $50 deposit increases the balance without
          increasing the return. USDC is assumed at $1.
        </p>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-muted">
              <th>UTC</th>
              <th>Value</th>
              <th>Flow</th>
              <th>Return</th>
            </tr>
          </thead>
          <tbody>
            {model.points.map((p, i) => (
              <tr key={p.day} className="border-t border-line/50">
                <td className="py-1.5">Dec {p.day}</td>
                <td>${p.equity}</td>
                <td>${p.flow}</td>
                <td>{stats.series[i].toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
