"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Comparison =
  | { basis: "premium-discount" | "change-versus-close"; percent: number; ageMs: number; perShare: number }
  | { reason: "unverified-token" | "invalid-price" | "missing-reference" | "invalid-reference" | "unaligned" };

type Report = {
  observedAt: string;
  session: "regular" | "closed";
  lastClose: string;
  tracker: { symbol: string; name: string; price: number | null; observedAt: string | null; mint: string; change7d: number | null };
  reference: { symbol: string; price: number; observedAt: string; quality: "fresh" | "stale" } | null;
  referenceConfigured: boolean;
  comparison: Comparison;
};

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; report: Report };

const withheld: Record<string, string> = {
  "missing-reference": "No share price is available from the reference source.",
  "invalid-reference": "The share price failed validation and was discarded.",
  "unverified-token": "The tracker price could not be verified or is out of date.",
  "invalid-price": "A price failed validation and was discarded.",
  unaligned: "The share and tracker prices are not from matching times, so they are not compared.",
};

const failures: Record<number, string> = {
  429: "CoinGecko is rate limiting requests. Try again in a minute.",
  503: "CoinGecko access is not configured for this deployment.",
};

async function load(): Promise<State> {
  try {
    const response = await fetch("/api/research/nvidia", { cache: "no-store" });
    if (!response.ok) {
      return { status: "error", message: failures[response.status] ?? "The NVIDIA data source did not respond. Nothing is shown rather than a guess." };
    }
    return { status: "ready", report: (await response.json()) as Report };
  } catch {
    return { status: "error", message: "The network request failed. Nothing is shown rather than a guess." };
  }
}

const usd = (value: number | null) => (value === null ? "—" : "$" + value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const utc = (iso: string | null) => (iso ? new Date(iso).toUTCString() : "unknown time");
const hours = (ms: number) => (ms < 3_600_000 ? Math.max(1, Math.round(ms / 60_000)) + " minutes" : (ms / 3_600_000).toFixed(1) + " hours");

export default function ResearchPage() {
  const [state, setState] = useState<State>({ status: "loading" });
  const refresh = useCallback(() => {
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
    <div className="mx-auto w-full max-w-[64rem] px-5 py-9">
      <Link href="/discover" className="text-sm font-semibold text-brand underline">
        ← Discover
      </Link>
      <h1 className="mt-5 text-3xl font-semibold tracking-tight">NVIDIA across markets</h1>
      <p className="my-3 text-sm text-ink-2">Instrument comparison · No executable prices on this screen</p>

      {state.status === "loading" && (
        <p role="status" className="my-8 text-sm text-ink-2">
          Loading live NVIDIA prices…
        </p>
      )}
      {state.status === "error" && (
        <div role="alert" className="my-8 rounded-2xl border border-loss/40 bg-surface p-5">
          <p className="text-sm">{state.message}</p>
          <button onClick={refresh} className="mt-3 cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold">
            Retry
          </button>
        </div>
      )}
      {state.status === "ready" && <Ready report={state.report} onRefresh={refresh} />}

      <button disabled className="mt-5 cursor-not-allowed rounded-xl border border-line bg-sunken px-5 py-3 text-sm text-muted">
        Trading unavailable for these instruments
      </button>
    </div>
  );
}

function Ready({ report, onRefresh }: { report: Report; onRefresh: () => void }) {
  const { comparison, tracker, reference } = report;
  const ok = "percent" in comparison;
  const closed = report.session === "closed";
  return (
    <>
      <section aria-live="polite" className="my-6 rounded-2xl border border-brand/30 bg-brand-soft p-6">
        <h2 className="font-medium text-brand-light">
          {!ok ? "Comparison withheld" : comparison.basis === "change-versus-close" ? "Change versus last regular close" : "Tracker premium or discount"}
        </h2>
        <p className="my-3 font-mono text-4xl text-ink">
          {ok ? (comparison.percent > 0 ? "+" : "") + comparison.percent.toFixed(2) + "%" : "—"}
        </p>
        <p className="text-sm text-ink-2">
          {ok
            ? comparison.basis === "change-versus-close"
              ? `US market closed. The share reference is the ${utc(report.lastClose)} close, ${hours(comparison.ageMs)} before the tracker price.`
              : "Matched regular-session prices. A negative value is a discount."
            : (reference || !report.referenceConfigured ? withheld[comparison.reason] : withheld["missing-reference"]) +
              (!report.referenceConfigured ? " The share price source (FMP) is not configured." : "")}
        </p>
        <p className="mt-4 text-xs text-muted">
          Observed {utc(report.observedAt)} · Paired observations: {ok ? 1 : 0}
        </p>
      </section>

      <div className="my-5 grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs font-semibold tracking-wide text-sky uppercase">NVDA</p>
          <h2 className="mt-1 text-lg font-semibold">Reference share</h2>
          <p className="mt-5 font-mono text-2xl">{usd(reference?.price ?? null)}</p>
          <p className="text-xs text-ink-2">USD per share</p>
          <p className="mt-5 text-sm font-semibold">{closed ? "US market closed" : "Regular session"}</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-2">
            {reference ? `Financial Modeling Prep · ${utc(reference.observedAt)}${reference.quality === "stale" ? " · last close" : ""}` : "No share price available"}
          </p>
        </article>
        <article className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs font-semibold tracking-wide text-sky uppercase">{tracker.symbol}</p>
          <h2 className="mt-1 text-lg font-semibold">Tokenized tracker</h2>
          <p className="mt-5 font-mono text-2xl">{usd(tracker.price)}</p>
          <p className="text-xs text-ink-2">USD per token</p>
          <p className="mt-5 text-sm font-semibold">Onchain, continuous</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-2">
            CoinGecko · {utc(tracker.observedAt)} · Solana mint{" "}
            <span className="font-mono break-all">{tracker.mint}</span>
          </p>
        </article>
        <article className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs font-semibold tracking-wide text-sky uppercase">NVDA-PERP</p>
          <h2 className="mt-1 text-lg font-semibold">Perpetual</h2>
          <p className="mt-5 font-mono text-2xl">—</p>
          <p className="text-xs text-ink-2">USD per contract</p>
          <p className="mt-5 text-sm font-semibold">No perpetual venue connected</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-2">
            A perpetual carries leverage and funding that a share or tracker does not. No mark or funding rate is shown until a venue is connected.
          </p>
        </article>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={onRefresh} className="cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold">
          Refresh
        </button>
        <p className="text-xs text-muted">CoinGecko tracker price · FMP share reference</p>
      </div>

      <details className="mt-5 rounded-xl border border-line bg-surface p-4 text-sm">
        <summary className="cursor-pointer font-semibold">How the comparison works</summary>
        <p className="mt-3 text-ink-2">
          Divide the tracker price per equivalent share by the reference price, subtract one and multiply by 100. The
          tracker is treated as one token per share, which is the issuer&apos;s stated design and is not checked here. The
          tracker mint comes from CoinGecko. During the regular session the share quote must be under a minute old.
          Outside it, the tracker is compared with the official close only. Exchange holidays are not modeled, so a
          mismatched close withholds the result. A gap after the close can reflect a stale reference and does not
          establish an available profit.
        </p>
      </details>
    </>
  );
}
