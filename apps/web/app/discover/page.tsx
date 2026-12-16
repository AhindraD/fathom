"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { Asset, RangeDays } from "@/lib/discovery";
import { heatColor, treemap } from "@/lib/heatmap";
import { Trending } from "./trending";

type Markets = { assets: Asset[]; hiddenStablecoins: number; observedAt: string | null };
type Series = { points: { t: number; usd: number }[]; first: number | null; last: number | null; change: number | null; partial: boolean };
type Load<T> = { state: "loading" } | { state: "error"; reason: string } | { state: "ready"; data: T };

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const small = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 4 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const price = (n: number | null) => (n === null ? "—" : n < 1 ? small.format(n) : money.format(n));
const percent = (n: number | null) => (n === null ? "—" : (n > 0 ? "+" : "") + n.toFixed(2) + "%");
const day = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const card = "rounded-2xl border border-line bg-surface p-5";
const action =
  "cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold transition-colors hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const messages: Record<string, string> = {
  unconfigured: "CoinGecko is not configured on this server.",
  limited: "CoinGecko rate limit reached. Try again shortly.",
  unavailable: "CoinGecko is unavailable right now.",
  invalid: "CoinGecko returned data this app could not verify.",
};
const explain = (reason: string) => messages[reason] ?? messages.unavailable;

async function load<T>(url: string, signal: AbortSignal): Promise<Load<T>> {
  try {
    const response = await fetch(url, { cache: "no-store", signal });
    const body = await response.json().catch(() => null);
    if (!response.ok) return { state: "error", reason: body?.error ?? "unavailable" };
    return { state: "ready", data: body as T };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    return { state: "error", reason: "unavailable" };
  }
}

function Chart({ symbol, series }: { symbol: string; series: Series }) {
  const { points } = series;
  if (points.length < 2) return <p className="py-16 text-center text-ink-2">No observations to plot.</p>;
  const values = points.map((p) => p.usd);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const t0 = points[0].t;
  const span = points[points.length - 1].t - t0 || 1;
  const x = (t: number) => 14 + (525 * (t - t0)) / span;
  const y = (v: number) => 192 - (166 * (v - min)) / (max - min || 1);
  const path = points.map((p, i) => (i ? "L" : "M") + x(p.t).toFixed(1) + " " + y(p.usd).toFixed(1)).join(" ");
  return (
    <svg viewBox="0 0 640 236" className="w-full" role="img" aria-label={symbol + " daily price in USD. Open evidence for values."}>
      {[max, (max + min) / 2, min].map((v, i) => (
        <g key={i}>
          <line x1="14" x2="540" y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeDasharray="4 4" />
          <text x="636" y={y(v) + 5} textAnchor="end" fill="var(--color-muted)" fontSize="15">
            {price(v)}
          </text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--color-brand)" strokeWidth="4" strokeLinejoin="round" />
      {points.map((p) => (
        <circle key={p.t} cx={x(p.t)} cy={y(p.usd)} r="5" fill="var(--color-sky)">
          <title>{day(p.t) + " · " + price(p.usd)}</title>
        </circle>
      ))}
      <text x={x(points[0].t)} y="229" fontSize="16" fill="var(--color-muted)">
        {day(points[0].t)}
      </text>
      <text x={x(points[points.length - 1].t)} y="229" textAnchor="end" fontSize="16" fill="var(--color-muted)">
        {day(points[points.length - 1].t)}
      </text>
    </svg>
  );
}

function SolQuote() {
  const [text, setText] = useState("Live quote is separate from chart history");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    try {
      const response = await fetch("/api/sol", { cache: "no-store" });
      const { observation: o } = await response.json();
      setText(
        o
          ? (o.quality === "fresh" ? "Snapshot" : "Stale") + " · " + price(Number(o.value)) + " · " + new Date(o.observedAt).toUTCString()
          : "Quote unavailable. Chart history unchanged.",
      );
    } catch {
      setText("Quote unavailable. Chart history unchanged.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs">
      <p role="status" className="text-ink-2">
        {text}
      </p>
      <button disabled={busy} className={action + " bg-field"} onClick={refresh}>
        {busy ? "Checking…" : "Check SOL/USD"}
      </button>
    </div>
  );
}

function Heatmap({ assets, days, selected, onSelect }: { assets: Asset[]; days: RangeDays; selected: string; onSelect: (id: string) => void }) {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 640px)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const tiles = useMemo(() => {
    const sized = assets.filter((a) => a.change !== null && a.marketCap && a.marketCap > 0).slice(0, wide ? 40 : 24);
    const rects = treemap(sized.map((a) => ({ id: a.id, weight: Math.sqrt(a.marketCap!) })), wide ? 16 : 4, wide ? 8 : 5);
    return rects.map((r) => ({ ...r, asset: sized.find((a) => a.id === r.id)! }));
  }, [assets, wide]);
  return (
    <section aria-label="Return heatmap" className="mb-5">
      <div className="relative w-full overflow-hidden rounded-2xl border border-line bg-surface" style={{ aspectRatio: wide ? "16 / 8" : "4 / 5" }}>
        {tiles.map(({ asset: a, x, y, w, h }) => {
          const area = (w * h) / 100;
          return (
            <button
              key={a.id}
              aria-pressed={selected === a.id}
              aria-label={`${a.symbol} ${percent(a.change)} over ${days} days`}
              onClick={() => onSelect(a.id)}
              style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, background: heatColor(a.change) }}
              className="absolute box-border flex cursor-pointer flex-col items-center justify-center overflow-hidden border border-canvas/70 p-0.5 text-center transition-[filter] hover:brightness-125 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink aria-pressed:z-10 aria-pressed:outline-2 aria-pressed:outline-offset-[-2px] aria-pressed:outline-brand-light"
            >
              {area > 0.6 && <span className={"font-bold " + (area > 6 ? "text-lg" : area > 2 ? "text-sm" : "text-[11px]")}>{a.symbol}</span>}
              {area > 1.4 && <span className={"font-mono " + (area > 6 ? "text-sm" : "text-[11px]")}>{percent(a.change)}</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-ink-2">
        {days}D price change · tile area follows the square root of market cap so small assets stay visible · tile color shows
        the size of the move, capped at ±10%
      </p>
    </section>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense>
      <Discovery />
    </Suspense>
  );
}

function Discovery() {
  const params = useSearchParams();
  const [days, setDays] = useState<RangeDays>(params.get("days") === "14" ? 14 : 7);
  const [id, setId] = useState(params.get("asset") ?? "solana");
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [markets, setMarkets] = useState<Load<Markets>>({ state: "loading" });
  const [series, setSeries] = useState<Load<Series>>({ state: "loading" });
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setMarkets({ state: "loading" });
    load<Markets>(`/api/markets?days=${days}`, controller.signal)
      .then(setMarkets)
      .catch(() => undefined);
    return () => controller.abort();
  }, [days, retry]);

  const assets = markets.state === "ready" ? markets.data.assets : [];
  const selected = assets.find((a) => a.id === id) ?? assets.find((a) => a.id === "solana") ?? assets[0];
  const selectedId = selected?.id;

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    setSeries({ state: "loading" });
    load<Series>(`/api/markets/chart?id=${encodeURIComponent(selectedId)}&days=${days}`, controller.signal)
      .then(setSeries)
      .catch(() => undefined);
    return () => controller.abort();
  }, [selectedId, days, retry]);

  const matches = assets.filter((a) => (a.name + " " + a.symbol).toLowerCase().includes(query.trim().toLowerCase()));
  const filtered = showAll || query.trim() ? matches : matches.slice(0, 25);
  const chart = series.state === "ready" ? series.data : null;

  return (
    <div className="mx-auto w-full max-w-[70rem] px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Discover</h1>
          <p className="mt-2 text-sm text-ink-2">Solana markets · USD · live from CoinGecko</p>
        </div>
        <div className="rounded-xl bg-field p-1">
          {([7, 14] as const).map((n) => (
            <button key={n} className={action + " aria-pressed:bg-raised aria-pressed:text-ink"} aria-pressed={days === n} onClick={() => setDays(n)}>
              {n}D
            </button>
          ))}
        </div>
      </div>

      {markets.state === "loading" && (
        <div role="status" className="mb-5 rounded-2xl border border-line bg-surface p-10 text-center text-sm text-ink-2">
          Loading CoinGecko markets…
        </div>
      )}
      {markets.state === "error" && (
        <div role="alert" className="mb-5 rounded-2xl border border-loss/40 bg-loss-soft p-6 text-sm">
          <p className="font-semibold">{explain(markets.reason)}</p>
          <p className="mt-1 text-ink-2">No prices are shown while data is unavailable.</p>
          <button className={action + " mt-3 bg-field"} onClick={() => setRetry((n) => n + 1)}>
            Retry
          </button>
        </div>
      )}
      {markets.state === "ready" && !assets.length && (
        <p role="status" className="mb-5 rounded-2xl border border-line bg-surface p-6 text-sm text-ink-2">
          CoinGecko returned no assets for this view.
        </p>
      )}
      {markets.state === "ready" && assets.length > 0 && <Heatmap assets={assets} days={days} selected={selected!.id} onSelect={setId} />}

      {selected && (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.8fr]">
          <section className={card + " min-w-0 lg:col-start-2 lg:row-start-1"} aria-label="Asset detail">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold" aria-live="polite">
                {selected.name} · {selected.symbol}
              </h2>
              <button className={action + " bg-field"} onClick={() => drawer.current?.showModal()} disabled={!chart}>
                View evidence
              </button>
            </div>
            <div className="my-4 flex items-baseline gap-3 font-mono">
              <strong className="text-2xl">{price(selected.price)}</strong>
              <span className="text-ink-2">
                {percent(selected.change)} · {days}D
              </span>
            </div>
            {series.state === "loading" && (
              <p role="status" className="py-16 text-center text-ink-2">
                Loading price history…
              </p>
            )}
            {series.state === "error" && (
              <p role="alert" className="py-10 text-center text-sm">
                {explain(series.reason)} History is withheld.
              </p>
            )}
            {chart && <Chart symbol={selected.symbol} series={chart} />}
            {selected.id === "solana" && (
              <Link className="text-sm font-semibold text-brand underline" href="/trade">
                Review SOL and USDC quotes →
              </Link>
            )}
            <p className="mt-2 text-xs text-ink-2">
              Daily USD closes from CoinGecko
              {chart?.points.length ? ` · ${day(chart.points[0].t)} to ${day(chart.points[chart.points.length - 1].t)} UTC` : ""}
              {chart?.partial ? " · Partial history" : ""}
              {markets.state === "ready" && markets.data.observedAt ? ` · Markets updated ${new Date(markets.data.observedAt).toUTCString()}` : ""}
            </p>
            {selected.id === "solana" && <SolQuote />}
            <div className="mt-4 border-t border-line pt-4 text-xs">
              <a className="font-semibold text-sky underline" href="https://www.coingecko.com/en/api">
                Data provided by CoinGecko
              </a>
            </div>
          </section>
          <section className={card + " min-w-0 lg:col-start-1 lg:row-start-1"}>
            <input
              type="search"
              className="mb-4 w-full rounded-lg border border-line bg-field px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-brand"
              aria-label="Search assets"
              placeholder="Search name or symbol"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="text-muted">
                  <th className="text-left font-medium">Asset</th>
                  <th className="font-medium">USD</th>
                  <th className="font-medium">{days}D</th>
                  <th className="hidden font-medium sm:table-cell">Mkt cap</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id} className="border-t border-line/50">
                    <td className="text-left">
                      <button
                        className="cursor-pointer py-3 font-bold aria-pressed:text-brand aria-pressed:underline"
                        aria-pressed={selected.id === a.id}
                        onClick={() => setId(a.id)}
                      >
                        {a.symbol}
                      </button>
                    </td>
                    <td className="font-mono">{price(a.price)}</td>
                    <td className={"font-mono " + (a.change === null ? "" : a.change >= 0 ? "text-gain" : "text-loss")}>{percent(a.change)}</td>
                    <td className="hidden font-mono sm:table-cell">{a.marketCap ? "$" + compact.format(a.marketCap) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!query.trim() && matches.length > 25 && (
              <button className={action + " mt-3 bg-field"} onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Show top 25" : `Show all ${matches.length}`}
              </button>
            )}
            {!filtered.length && (
              <p role="status" className="mt-4 text-sm text-ink-2">
                No matching assets
              </p>
            )}
            {markets.state === "ready" && markets.data.hiddenStablecoins > 0 && (
              <p className="mt-4 text-xs text-ink-2">{markets.data.hiddenStablecoins} stablecoins hidden from the heatmap and table.</p>
            )}
            <p className="mt-3 text-xs text-ink-2">
              Looking for equities?{" "}
              <Link href="/research" className="font-semibold text-brand underline">
                Compare NVIDIA instruments →
              </Link>
            </p>
          </section>
        </div>
      )}

      <Trending />

      <dialog
        ref={drawer}
        aria-label="Price evidence"
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-md overflow-auto border-l border-line bg-surface p-6 text-ink backdrop:bg-canvas/70"
      >
        <button className={action + " float-right bg-field"} onClick={() => drawer.current?.close()}>
          Close
        </button>
        <h2 className="text-xl font-bold">
          {selected?.symbol} · {days}D
        </h2>
        <p className="my-5 text-sm text-ink-2">
          Daily closes in USD from CoinGecko. Return compares the first and last prices in range. A missing day is not filled.
        </p>
        {!chart?.points.length ? (
          <p>No reference data</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-muted">
                <th className="font-medium">Day (UTC)</th>
                <th className="font-medium">USD</th>
              </tr>
            </thead>
            <tbody>
              {chart.points.map((p) => (
                <tr key={p.t} className="border-t border-line">
                  <td className="py-2">{day(p.t)}</td>
                  <td className="font-mono">{price(p.usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </dialog>
    </div>
  );
}
