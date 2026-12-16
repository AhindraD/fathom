"use client";

import { useEffect, useState } from "react";
import { publicView, type Report } from "@fathom/portfolio/report";
import { REJECTION_TEXT, type Rejection, type Summary } from "@fathom/portfolio/summary";

type State =
  | { status: "checking" }
  | { status: "off" }
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; summary: Summary; model: string }
  | { status: "rejected"; reason: Rejection | null }
  | { status: "failed"; message: string };

const button = "cursor-pointer rounded-xl border border-line px-3 py-1.5 text-sm text-ink disabled:opacity-50";
const FAILURES: Record<number, string> = {
  429: "Summaries are rate limited right now. Try again in a minute.",
  503: "Summaries are not set up on this server.",
};

/** Optional model-written summary for one report. It is shown only if the server's evidence check passed, and it never replaces the claims. */
export function SummaryPanel({ report }: { report: Report }) {
  const [state, setState] = useState<State>({ status: "checking" });

  useEffect(() => {
    let live = true;
    fetch("/api/reports/summary", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { available?: boolean } | null) => live && setState({ status: body?.available ? "idle" : "off" }))
      .catch(() => live && setState({ status: "off" }));
    return () => {
      live = false;
    };
  }, []);

  async function write() {
    setState({ status: "loading" });
    try {
      const response = await fetch("/api/reports/summary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ report: publicView(report) }) });
      const body = (await response.json().catch(() => null)) as { summary?: Summary; model?: string; error?: string; reason?: Rejection } | null;
      if (response.ok && body?.summary && body.model) return setState({ status: "ready", summary: body.summary, model: body.model });
      if (response.status === 422) return setState({ status: "rejected", reason: body?.reason ?? null });
      setState({ status: "failed", message: FAILURES[response.status] ?? "The summary service did not respond. The report above is unchanged." });
    } catch {
      setState({ status: "failed", message: "The network request failed. The report above is unchanged." });
    }
  }

  if (state.status === "checking" || state.status === "off" || report.claims.length === 0) return null;
  const number = (id: string) => report.evidence.findIndex((e) => e.id === id) + 1;

  return (
    <div role="group" aria-label="Summary" className="rounded-xl border border-line p-3">
      <h3 className="font-semibold">Plain-language summary (optional)</h3>
      {(state.status === "idle" || state.status === "loading" || state.status === "failed" || state.status === "rejected") && (
        <div className="mt-2 space-y-2 text-sm">
          <p className="text-ink-2">
            Sends this report&apos;s public readings, and nothing from your wallet, to Google Gemini. The answer is shown only if every number and source in it matches the evidence
            below. Otherwise it is discarded.
          </p>
          <button onClick={() => void write()} disabled={state.status === "loading"} className={button}>
            {state.status === "loading" ? "Writing and checking…" : state.status === "idle" ? "Write a summary with Gemini" : "Try again"}
          </button>
        </div>
      )}
      {state.status === "rejected" && (
        <p role="alert" className="mt-2 text-sm">
          The summary was discarded because {state.reason ? REJECTION_TEXT[state.reason] : "it did not match the evidence"}. The claims above are unchanged and nothing from the model is shown.
        </p>
      )}
      {state.status === "failed" && (
        <p role="alert" className="mt-2 text-sm">
          {state.message}
        </p>
      )}
      {state.status === "ready" && (
        <div className="mt-2 space-y-2 text-sm">
          {state.summary.sentences.map((sentence, i) => (
            <p key={i}>
              {sentence.text}{" "}
              {sentence.evidence.map((id) => (
                <a key={id} href={`#evidence-${id}`} aria-label={`Evidence ${number(id)}`} className="text-brand underline">
                  [{number(id)}]
                </a>
              ))}
            </p>
          ))}
          <p className="text-ink-2">
            Written by {state.model}. Every number and source was checked against this report&apos;s evidence. The claims above remain the report&apos;s own statement. This is not advice.
          </p>
        </div>
      )}
    </div>
  );
}
