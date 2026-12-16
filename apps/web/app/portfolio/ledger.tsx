"use client";
import { useEffect, useState } from "react";
import type { LedgerEvent } from "@fathom/portfolio";
import { explorerUrl, groupLedger } from "@/lib/ledger-view";

/** Fathom's own record of reconciled devnet fills for this address. Read-only. */
export function LedgerPanel({ owner }: { owner: string }) {
  const [events, setEvents] = useState<LedgerEvent[]>();
  const [message, setMessage] = useState("Reading the Fathom devnet ledger…");

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      const response = await fetch("/api/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, network: "devnet" }),
        signal: controller.signal,
      });
      if (!response.ok) {
        setMessage(response.status === 503 ? "The Fathom ledger is not available (database not configured)." : "The Fathom ledger could not be read.");
        return;
      }
      const result = await response.json();
      if (result.owner !== owner) throw Error();
      setEvents(result.events);
    })().catch(() => {
      if (!controller.signal.aborted) setMessage("The Fathom ledger could not be read.");
    });
    return () => controller.abort();
  }, [owner]);

  const groups = events ? groupLedger(events) : [];
  return (
    <section aria-label="Devnet ledger" className="mt-4 rounded-xl border border-line bg-field p-4 text-sm">
      <h3 className="font-semibold">Fathom devnet ledger</h3>
      <p className="mt-1 text-xs text-ink-2">
        Fills Fathom reconciled from finalized devnet evidence. Devnet funds have no real value and no USD is recorded.
      </p>
      {!events && <p role="status" className="mt-3">{message}</p>}
      {events && !groups.length && (
        <p className="mt-3">No Fathom devnet fills for this address yet. Approve a rehearsal on Trade, then use Check fill on-chain.</p>
      )}
      {groups.length > 0 && (
        <ol className="mt-3 space-y-3">
          {groups.map((g) => (
            <li key={g.signature} className="rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-mono text-xs">Slot {g.slot} · {g.signature.slice(0, 8)}…{g.signature.slice(-6)}</span>
                <strong className="font-mono">{g.net} net</strong>
              </div>
              <ul className="mt-2 space-y-1">
                {g.rows.map((r) => (
                  <li key={r.index} className="flex justify-between gap-3">
                    <span>{r.label}</span>
                    <span className="font-mono">{r.amount}</span>
                  </li>
                ))}
              </ul>
              <a className="mt-2 inline-block text-brand underline" target="_blank" rel="noreferrer" href={explorerUrl(g.signature)}>
                View on Solana Explorer
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
