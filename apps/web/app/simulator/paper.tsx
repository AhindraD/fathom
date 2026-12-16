"use client";

import { useEffect, useState } from "react";
import { replay, type Step } from "@fathom/portfolio";

const storageKey = "fathom.paper.synthetic-sol-dec26.v1";
type Prices = (number | null)[];
const button =
  "cursor-pointer rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-canvas disabled:opacity-50";

async function save(revision: number, steps: Step[], prices: Prices, signal?: AbortSignal) {
  const response = await fetch("/api/paper", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revision, steps }),
    signal,
  });
  if (!response.ok) throw Error(response.status === 409 ? "conflict" : "unavailable");
  const data = await response.json();
  return { book: replay(prices, data.steps), revision: data.revision as number };
}

function Book({ prices }: { prices: Prices }) {
  const [book, setBook] = useState(() => replay(prices, []));
  const [ready, setReady] = useState(false);
  const [units, setUnits] = useState("1");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(-1);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let legacy: Step[] = [];
      try {
        legacy = replay(prices, JSON.parse(localStorage.getItem(storageKey) ?? "[]")).steps;
      } catch {
        setMessage("Could not read old practice history.");
      }
      try {
        const result = await save(-1, legacy, prices, controller.signal);
        if (controller.signal.aborted) return;
        setBook(result.book);
        setRevision(result.revision);
        setReady(true);
        try {
          localStorage.removeItem(storageKey);
        } catch {
          setMessage("Database connected. Browser cleanup unavailable.");
        }
      } catch {
        if (!controller.signal.aborted) setMessage("Database unavailable. Reload to retry. No changes saved.");
      }
    }
    void load();
    return () => controller.abort();
  }, [prices]);
  async function apply(steps: Step[]) {
    try {
      replay(prices, steps);
    } catch {
      setMessage("Check available virtual funds and enter a positive whole SOL amount.");
      return;
    }
    setReady(false);
    try {
      const result = await save(revision, steps, prices);
      setBook(result.book);
      setRevision(result.revision);
      setMessage("");
      setReady(true);
    } catch {
      setMessage("Could not confirm the save. Reload to get the latest database balance.");
    }
  }
  return (
    <section aria-label="Paper trading" className="mb-8 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-xl font-semibold">Paper trading · SOL</h2>
      <p className="mt-2 text-sm text-ink-2">
        Separate $1,000 virtual account · Real SOL daily closes from CoinGecko, Dec 1 to Dec 15 2026 at 00:00 UTC. Each order fills the following day with
        0.2% adverse slippage and a 0.1% fee. No wallet required.
      </p>
      {revision < 0 ? (
        <p role="status">Waiting for saved account…</p>
      ) : (
        <div aria-live="polite" className="my-5 rounded-xl border border-line bg-field p-4">
          <p className="text-ink-2">
            Dec {book.day} · SOL {book.mark == null ? "price missing" : "$" + book.mark}
          </p>
          <p className="my-1 font-mono text-2xl">${book.value}</p>
          <p className="text-sm text-ink-2">
            Cash ${book.cash} · {book.units} SOL · P&amp;L {book.gain} USD
          </p>
          {book.done && <p className="mt-2 text-sm">End of range</p>}
        </div>
      )}
      <fieldset disabled={!ready || book.done} className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Whole SOL
          <input
            type="number"
            min="1"
            step="1"
            className="mt-1 block w-24 rounded-lg border border-line bg-field p-3 text-ink"
            value={units}
            onChange={(e) => setUnits(e.target.value)}
          />
        </label>
        {(["buy", "sell"] as const).map((side) => (
          <button
            key={side}
            className={button}
            onClick={() => apply([...book.steps, { side, units: Number(units) }])}
          >
            Paper {side}
          </button>
        ))}
        <button className={button} onClick={() => apply([...book.steps, null])}>
          Next day
        </button>
      </fieldset>
      {message && (
        <p role="alert" className="mt-3 text-sm">
          {message}
        </p>
      )}
      <ol className="mt-4 text-sm">
        {book.fills.map((f) => (
          <li key={f.day} className="border-t border-line py-2 text-ink-2">
            Dec {f.day} · {f.side} {f.units} SOL at ${f.price} · Fee ${f.fee}
          </li>
        ))}
      </ol>
      <button
        disabled={!ready}
        className="mt-3 cursor-pointer text-sm text-brand underline disabled:opacity-50"
        onClick={() => apply([])}
      >
        Reset virtual account
      </button>
    </section>
  );
}

/** Paper trading replays real SOL closes. Without them the account is paused, never filled from invented prices. */
export function Paper() {
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | { status: "ready"; prices: Prices }>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    fetch("/api/paper/prices", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const body = (await response.json()) as { prices: Prices };
        if (live) setState({ status: "ready", prices: body.prices });
      })
      .catch(() => live && setState({ status: "error" }));
    return () => {
      live = false;
    };
  }, [attempt]);
  if (state.status === "ready") return <Book prices={state.prices} />;
  return (
    <section aria-label="Paper trading" className="mb-8 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-xl font-semibold">Paper trading · SOL</h2>
      {state.status === "loading" ? (
        <p role="status" className="mt-3 text-sm text-ink-2">
          Loading real SOL prices…
        </p>
      ) : (
        <div role="alert" className="mt-3 text-sm">
          Real SOL prices are unavailable, so paper trading is paused. Nothing is filled from placeholder prices.{" "}
          <button
            className="ml-2 cursor-pointer rounded-lg border border-line px-3 py-1 font-semibold"
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
    </section>
  );
}
