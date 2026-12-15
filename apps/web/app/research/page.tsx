"use client";

import Link from "next/link";
import { useState } from "react";
import { scenarios } from "@/lib/fixtures/research";

export default function ResearchPage() {
  const [index, setIndex] = useState(0);
  const row = scenarios[index];
  const { percent, ageMs } = row.result;
  const marks = [
    ["NVDA", "Reference share", row.reference, row.closed ? "US market closed" : "Regular session", "USD per share", "Ownership reference · No funding"],
    ["NVDAx", "Tokenized tracker", row.token, "Onchain sample", "USD per displayed unit", "Issuer exposure · No leverage modeled"],
    ["NVDA-PERP", "Perpetual", row.perp, "Venue mark", "USD per contract", "Leverage and funding exposure · Rates unavailable"],
  ];
  return <div className="mx-auto w-full max-w-[64rem] px-5 py-9">
    <Link href="/discover" className="text-sm font-semibold text-brand underline">← Discover</Link>
    <h1 className="mt-5 text-3xl font-semibold tracking-tight">NVIDIA across markets</h1>
    <p className="my-3 text-sm text-ink-2">Synthetic scenarios · Research only · No executable prices</p>
    <div className="my-6 flex flex-wrap gap-2">{scenarios.map((scenario, i) =>
      <button key={scenario.label} aria-pressed={index===i} onClick={()=>setIndex(i)}
        className="cursor-pointer rounded-xl bg-surface px-4 py-3 text-sm font-semibold aria-pressed:bg-brand-deep aria-pressed:text-white">
        {scenario.label}
      </button>)}</div>
    <section aria-live="polite" className="rounded-2xl bg-brand-deep p-6 text-white">
      <h2 className="font-medium">{percent === undefined ? "Reference unavailable" : row.closed ? "Change versus last regular close" : "Tracker premium or discount"}</h2>
      <p className="my-3 font-mono text-4xl">{percent === undefined ? "—" : (percent>0?"+":"")+percent.toFixed(2)+"%"}</p>
      <p className="text-sm">{percent === undefined ? "Comparison withheld until a verified share price is available." :
        row.closed ? "Stale reference · " + Number(ageMs)/3600000 + " hours old · " + new Date(row.observedAt).toUTCString() :
        "Matched regular-session prices. A negative value indicates a discount."}</p>
      <p className="mt-4 text-xs text-brand-soft">{new Date(row.time).toUTCString()} · Paired samples: {percent === undefined ? 0 : 1}</p>
    </section>
    <div className="my-5 grid gap-4 md:grid-cols-3">{marks.map(([symbol, kind, value, session, unit, exposure]) =>
      <article key={symbol} className="rounded-2xl border border-line bg-surface p-5">
        <p className="text-xs font-semibold text-brand">{symbol}</p>
        <h2 className="mt-1 text-lg font-semibold">{kind}</h2>
        <p className="mt-5 font-mono text-2xl">{value ? "$"+value : "—"}</p>
        <p className="text-xs text-ink-2">{unit}</p>
        <p className="mt-5 text-sm font-semibold">{session}</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-2">{exposure}</p>
      </article>)}</div>
    <details className="rounded-xl border border-line p-4 text-sm">
      <summary className="cursor-pointer font-semibold">How the comparison works</summary>
      <p className="mt-3">Divide the tracker price per equivalent share by the reference price, subtract one and multiply by 100. Each example uses a one-to-one multiplier. The perpetual mark is shown separately. A weekend gap can reflect a stale close and does not establish an available profit.</p>
    </details>
    <button disabled className="mt-5 cursor-not-allowed rounded-xl bg-sunken px-5 py-3 text-sm text-ink-2">Trading unavailable in sample mode</button>
  </div>;
}
