"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { samples, snapshot, type RangeDays } from "@/lib/fixtures/discovery";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const price = (n: number | null) => n === null ? "—" : money.format(n);
const percent = (n: number | null) => n === null ? "—" : (n > 0 ? "+" : "") + n.toFixed(2) + "%";
const card = "rounded-2xl border border-line/60 bg-surface p-5";
const action = "cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand";

function Chart({ asset }: { asset: ReturnType<typeof snapshot> }) {
  const values = asset.points.flatMap(p => p.usd === null ? [] : [p.usd]);
  if (!values.length) return <p className="py-16 text-center">Reference unavailable. No observations to plot.</p>;
  const min = Math.min(...values), max = Math.max(...values);
  const x = (i: number) => 14 + 525 * i / (asset.points.length - 1);
  const y = (v: number) => 192 - 166 * (v - min) / (max - min || 1);
  return <svg viewBox="0 0 640 236" className="w-full" role="img" aria-label={asset.symbol + " daily price in USD. Open evidence for values."}>
    {[max,(max + min)/2,min].map((v,i) => <g key={i}>
      <line x1="14" x2="540" y1={y(v)} y2={y(v)} stroke="#c7d5db" strokeDasharray="4 4"/>
      <text x="636" y={y(v)+5} textAnchor="end" fill="#3a4d5c" fontSize="15">{price(v)}</text>
    </g>)}
    {asset.points.map(({ day, usd }, i) => {
      const previous = asset.points[i-1]?.usd;
      return <g key={day}>
        {usd !== null && previous != null && <line x1={x(i-1)} x2={x(i)} y1={y(previous)} y2={y(usd)} stroke="#0b6e6b" strokeWidth="4"/>}
        {usd !== null && <circle cx={x(i)} cy={y(usd)} r="5" fill="#0b6e6b"><title>{"Dec " + day + " · " + price(usd)}</title></circle>}
        {(i === 0 || i === asset.points.length-1) && <text x={x(i)} y="229" textAnchor={i ? "end" : "start"} fontSize="16" fill="#3a4d5c">Dec {day}</text>}
      </g>;
    })}
  </svg>;
}

function SolQuote() {
  const [text,setText] = useState("Separate from sample history");
  const [busy,setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    try {
      const response = await fetch("/api/sol", { cache: "no-store" });
      const { observation: o } = await response.json();
      setText(o ? (o.quality === "fresh" ? "Snapshot" : "Stale") + " · " + price(Number(o.value)) + " · " + new Date(o.observedAt).toUTCString() : "Quote unavailable. Sample chart unchanged.");
    } catch {
      setText("Quote unavailable. Sample chart unchanged.");
    } finally { setBusy(false); }
  }
  return <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs">
    <div><a className="font-semibold underline" href="https://www.coingecko.com/en/api">Data provided by CoinGecko</a>
    <p role="status" className="mt-1">{text}</p></div>
    <button disabled={busy} className={action+" bg-field"} onClick={refresh}>{busy ? "Checking…" : "Check SOL/USD"}</button>
  </div>;
}

export default function DiscoverPage() {
  return <Suspense><Discovery/></Suspense>;
}

function Discovery() {
  const params=useSearchParams();
  const [days,setDays] = useState<RangeDays>(params.get("days")==="14"?14:7);
  const [id,setId] = useState(samples.find(a=>a.id===params.get("asset"))?.id ?? "native-sol");
  const [query,setQuery] = useState("");
  const drawer = useRef<HTMLDialogElement>(null);
  const rows = samples.map(asset => snapshot(asset,days));
  const selected = rows.find(row => row.id === id)!;
  const filtered = rows.filter(r => (r.name+" "+r.symbol).toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="mx-auto w-full max-w-[70rem] px-4 py-8 sm:px-8">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold tracking-tight">Discover</h1>
      <p className="mt-2 text-sm text-ink-2">Sample markets · Dec 15, 2026 · 00:00 UTC · USD</p></div>
      <div className="rounded-xl bg-field p-1">{([7,14] as const).map(n => <button key={n} className={action+" aria-pressed:bg-raised"} aria-pressed={days===n} onClick={()=>setDays(n)}>{n}D</button>)}</div>
    </div>
    <section aria-label="Return heatmap" className="mb-5 grid grid-cols-3 gap-2 md:grid-cols-6">
      {rows.filter(a => a.change !== null).map(a => <button key={a.id} aria-pressed={id===a.id} onClick={()=>setId(a.id)}
        className={"cursor-pointer rounded-xl p-3 text-left aria-pressed:ring-2 aria-pressed:ring-brand aria-pressed:ring-offset-2 "+(a.change!>5?"bg-[#a6dfcc]":a.change!>=0?"bg-gain-soft":a.change!< -5?"bg-[#f7c0c2]":"bg-loss-soft")}>
        <span className="block text-sm font-bold">{a.symbol}</span><span className="font-mono text-sm">{percent(a.change)}</span>
      </button>)}
    </section>
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.8fr]">
      <section className={card+" min-w-0 lg:col-start-2 lg:row-start-1"} aria-label="Asset detail">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold" aria-live="polite">{selected.name} · {selected.symbol}</h2>
          <button className={action+" bg-field"} onClick={()=>drawer.current?.showModal()}>View evidence</button>
        </div>
        <div className="my-4 flex items-baseline gap-3 font-mono"><strong className="text-2xl">{price(selected.last)}</strong>
          <span>{percent(selected.change)} · {days}D</span></div>
        <Chart asset={selected}/>
        {id === "native-sol" && <Link className="text-sm font-semibold text-brand underline" href="/trade">Review SOL and USDC quotes →</Link>}
        {id === "nvda-share" && <Link className="text-sm text-brand underline" href="/research">Compare NVIDIA instruments →</Link>}
        <p className="mt-2 text-xs text-ink-2">Synthetic sample · Daily USD · Dec 15, 2026 UTC {selected.partial && "· Partial history"}</p>
        {id === "native-sol" && <SolQuote/>}
      </section>
      <section className={card+" min-w-0 lg:col-start-1 lg:row-start-1"}>
        <input type="search" className="mb-4 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm" aria-label="Search assets" placeholder="Search name or symbol" value={query} onChange={e=>setQuery(e.target.value)}/>
        <table className="w-full text-right text-xs"><thead><tr><th className="text-left">Asset</th><th>Sample USD</th><th>{days}D</th></tr></thead>
          <tbody>{filtered.map(a=><tr key={a.id} className="border-t border-line/50">
            <td className="text-left"><button className="cursor-pointer py-3 font-bold aria-pressed:text-brand aria-pressed:underline" aria-pressed={id===a.id} onClick={()=>setId(a.id)}>{a.symbol}</button></td>
            <td className="font-mono">{price(a.last)}</td><td className="font-mono">{percent(a.change)}</td>
          </tr>)}</tbody>
        </table>
        {!filtered.length && <p role="status" className="mt-4 text-sm">No matching assets</p>}
      </section>
    </div>
    <dialog ref={drawer} aria-label="Price evidence" className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-md overflow-auto bg-surface p-6 text-ink backdrop:bg-ink/40">
      <button className={action+" float-right bg-field"} onClick={()=>drawer.current?.close()}>Close</button>
      <h2 className="text-xl font-bold">{selected.symbol} · {days}D</h2>
      <p className="my-5 text-sm">Synthetic sample · December 2026, 00:00 UTC. Return compares the first and last daily prices. Missing days stay blank.</p>
      {!selected.points.length ? <p>No reference data</p> : <table className="w-full text-left text-sm"><thead><tr><th>Day</th><th>USD</th></tr></thead>
        <tbody>{selected.points.map(p=><tr key={p.day} className="border-t border-line"><td className="py-2">Dec {p.day}</td><td>{price(p.usd)}</td></tr>)}</tbody></table>}
    </dialog>
  </div>;
}
