"use client";

import { useCallback, useEffect, useState } from "react";

type Check = { id: string; label: string; status: "pass" | "warn" | "fail" | "info" | "unavailable"; detail: string };
type Verification = {
  observedAt: string;
  network: "mainnet";
  mint: string;
  symbol: string;
  verdict: "verified" | "blocked" | "incomplete";
  executable: false;
  checks: Check[];
  sources: string[];
};
type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: Verification };

const words: Record<Check["status"], string> = { pass: "Pass", warn: "Warning", fail: "Fail", info: "Info", unavailable: "Unavailable" };
const tone: Record<Check["status"], string> = {
  pass: "bg-brand-soft text-brand-light",
  warn: "bg-sunken text-ink",
  fail: "bg-sunken text-loss",
  info: "bg-sunken text-ink-2",
  unavailable: "bg-sunken text-muted",
};
const verdicts: Record<Verification["verdict"], string> = {
  verified: "Verified for research",
  blocked: "Blocked",
  incomplete: "Incomplete",
};

async function load(): Promise<State> {
  try {
    const response = await fetch("/api/research/tracker", { cache: "no-store" });
    if (!response.ok) {
      return {
        status: "error",
        message:
          response.status === 429
            ? "A data provider is rate limiting requests. Try again in a minute."
            : response.status === 503
              ? "Tracker verification is not configured for this deployment."
              : "Tracker verification is unavailable right now. No verdict is shown rather than a guess.",
      };
    }
    return { status: "ready", data: (await response.json()) as Verification };
  } catch {
    return { status: "error", message: "The network request failed. No verdict is shown rather than a guess." };
  }
}

export function TrackerVerification() {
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
    <section aria-label="Tracker verification" className="my-6 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Tracker verification</h2>
        {state.status === "ready" && (
          <p className="text-sm font-semibold" role="status">
            {state.data.symbol} · {verdicts[state.data.verdict]} · Execution unavailable
          </p>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-2">
        Read-only mainnet checks of the tracker mint. Nothing here can be signed.
      </p>
      {state.status === "loading" && (
        <p role="status" className="mt-4 text-sm text-ink-2">
          Reading the mint and routes…
        </p>
      )}
      {state.status === "error" && (
        <div role="alert" className="mt-4">
          <p className="text-sm">{state.message}</p>
          <button onClick={refresh} className="mt-3 cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold">
            Retry
          </button>
        </div>
      )}
      {state.status === "ready" && (
        <>
          <ul className="mt-4 divide-y divide-line">
            {state.data.checks.map((c) => (
              <li key={c.id} className="grid gap-1 py-3 sm:grid-cols-[11rem_6.5rem_1fr] sm:gap-4">
                <span className="text-sm font-semibold">{c.label}</span>
                <span>
                  <span className={"inline-block rounded-md px-2 py-0.5 text-xs font-semibold " + tone[c.status]}>{words[c.status]}</span>
                </span>
                <span className="text-sm text-ink-2">{c.detail}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Mint <span className="font-mono break-all">{state.data.mint}</span> · Observed{" "}
            {new Date(state.data.observedAt).toUTCString()} · {state.data.sources.join(" · ")}
          </p>
        </>
      )}
    </section>
  );
}
