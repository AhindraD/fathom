"use client";

import { motion, useReducedMotion } from "motion/react";
import { NVIDIA_HONESTY } from "@/lib/fixtures/landing";
import { Reveal } from "./reveal";

export function Honesty() {
  const reduce = useReducedMotion();

  return (
    <section
      className="border-t border-line/60 bg-canvas-deep"
      data-testid="honesty"
      data-fixture={NVIDIA_HONESTY.fixtureId}
    >
      <div className="mx-auto w-full max-w-[70rem] px-6 py-20 sm:px-12 lg:px-16">
        <Reveal>
          <p className="text-xs font-medium tracking-[0.14em] text-brand uppercase">{NVIDIA_HONESTY.asOfLabel}</p>
          <h2 className="mt-2 max-w-[22ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.04em]">
            Same ticker, three different instruments
          </h2>
          <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-ink-2">
            NVIDIA can appear as a listed share, a tokenized tracker and a perpetual. Fathom keeps units, sessions and
            issuers separate. {NVIDIA_HONESTY.missingReferenceReason}
          </p>
        </Reveal>

        <div className="mt-10 grid gap-3 md:grid-cols-3">
          {NVIDIA_HONESTY.instruments.map((row, i) => (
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

                {/* Mini spark — fixture visual only */}
                <svg viewBox="0 0 160 36" className="mt-4 h-9 w-full" aria-hidden>
                  <defs>
                    <linearGradient id={`honest-${i}`} x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0" stopColor="var(--color-sky)" />
                      <stop offset="1" stopColor="var(--color-brand)" />
                    </linearGradient>
                  </defs>
                  <path
                    d={
                      i === 0
                        ? "M0 28 H160"
                        : i === 1
                          ? "M0 22 C40 18, 80 10, 120 14 S150 8, 160 12"
                          : "M0 18 C30 28, 60 8, 90 20 S130 6, 160 16"
                    }
                    fill="none"
                    stroke={i === 0 ? "var(--color-muted)" : `url(#honest-${i})`}
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity={i === 0 ? 0.35 : 0.85}
                    strokeDasharray={i === 0 ? "4 6" : undefined}
                  />
                </svg>

                <dl className="mt-3 space-y-2 text-sm">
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
                    <dd className="font-mono text-right">{row.mark}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Premium</dt>
                    <dd className="text-right text-muted">{row.premium ?? "Hidden"}</dd>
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
