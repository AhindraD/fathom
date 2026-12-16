"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { loadReport, withheld, type ReportState } from "@/lib/nvidia-report";
import { Reveal } from "./reveal";

const usd = (value: number | null | undefined) =>
  value == null ? "—" : value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Three NVIDIA instruments with live marks. A missing price is shown as a dash, never replaced. */
export function Honesty() {
  const reduce = useReducedMotion();
  const [state, setState] = useState<ReportState>({ status: "loading" });
  useEffect(() => {
    let live = true;
    void loadReport().then((next) => live && setState(next));
    return () => {
      live = false;
    };
  }, []);

  const report = state.status === "ready" ? state.report : null;
  const comparison = report?.comparison;
  const percent = comparison && "percent" in comparison ? comparison.percent : null;
  const closed = report ? report.session === "closed" : null;
  const reason =
    state.status === "error"
      ? state.message
      : state.status === "loading"
        ? "Loading live prices."
        : comparison && "reason" in comparison
          ? withheld[comparison.reason]
          : "Shown only against a verified, time-aligned share price.";

  const rows = [
    {
      kind: "Reference share",
      symbol: "NVDA",
      unit: "USD / share",
      session: closed === null ? "US regular" : closed ? "US regular · closed" : "US regular · open",
      mark: usd(report?.reference?.price),
      premium: null as string | null,
      note: report
        ? report.reference
          ? closed
            ? "Last regular close, from Financial Modeling Prep."
            : "Regular-session quote, from Financial Modeling Prep."
          : "No share price available."
        : "Waiting for the reference.",
    },
    {
      kind: "Tokenized tracker",
      symbol: "NVDAx",
      unit: "USD / token",
      session: "Solana · continuous",
      mark: usd(report?.tracker.price),
      premium: percent === null ? null : (percent > 0 ? "+" : "") + percent.toFixed(2) + "%",
      note: "Issuer mint on Solana, priced by CoinGecko.",
    },
    {
      kind: "Perpetual",
      symbol: "NVDA-PERP",
      unit: "USD mark / contract",
      session: "Venue · 24h",
      mark: "—",
      premium: null as string | null,
      note: "No perpetual venue connected. Funding and leverage would apply, and it is not ownership of the share.",
    },
  ];

  return (
    <section className="border-t border-line/60 bg-canvas-deep" data-testid="honesty">
      <div className="mx-auto w-full max-w-[70rem] px-6 py-20 sm:px-12 lg:px-16">
        <Reveal>
          <p className="text-xs font-medium tracking-[0.14em] text-brand uppercase">
            {closed === null ? "Live prices" : closed ? "US market closed" : "US market open"}
          </p>
          <h2 className="mt-2 max-w-[22ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.04em]">
            Same ticker, three different instruments
          </h2>
          <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-ink-2">
            NVIDIA can appear as a listed share, a tokenized tracker and a perpetual. Fathom keeps units, sessions and
            issuers separate. {percent === null ? "Without a verified reference price, premium is hidden. " : ""}
            {reason}
          </p>
        </Reveal>

        <div className="mt-10 grid gap-3 md:grid-cols-3">
          {rows.map((row, i) => (
            <Reveal key={row.kind} delay={i * 0.06}>
              <motion.article
                className="card group relative flex h-full flex-col overflow-hidden p-5"
                whileHover={reduce ? undefined : { y: -3 }}
                transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand/50 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                />
                <p className="text-xs font-medium tracking-wide text-muted uppercase">{row.kind}</p>
                <h3 className="mt-2 font-mono text-xl font-semibold tracking-tight">{row.symbol}</h3>
                <dl className="mt-5 space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Unit</dt>
                    <dd className="text-right text-ink-2">{row.unit}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Session</dt>
                    <dd className="text-right text-ink-2">{row.session}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Mark</dt>
                    <dd className="text-right font-mono">{row.mark}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">{closed ? "Versus close" : "Premium"}</dt>
                    <dd className="text-right font-mono text-ink-2">{row.premium ?? (i === 1 ? "Hidden" : "—")}</dd>
                  </div>
                </dl>
                <p className="mt-4 flex-1 text-sm leading-relaxed text-ink-2">{row.note}</p>
              </motion.article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
