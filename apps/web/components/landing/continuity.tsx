"use client";

import { clsx } from "clsx";
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { useRef, useState } from "react";
import { CONTINUITY_STEPS } from "@/lib/fixtures/landing";
import { Reveal } from "./reveal";

export function Continuity() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (reduce) return;
    const idx = Math.min(CONTINUITY_STEPS.length - 1, Math.floor(v * CONTINUITY_STEPS.length));
    setActive(idx);
  });

  return (
    <section id="how" ref={ref} className="relative" data-testid="continuity" data-fixture="landing-preview-v1/continuity">
      <div className="mx-auto max-w-[70rem] px-6 py-20 sm:px-12 lg:px-16">
        <Reveal>
          <h2 className="max-w-[18ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.04em]">
            One continuous loop
          </h2>
          <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-ink-2">
            From discovery to a reconciled holding without losing the research context. Scroll through the path.
          </p>
        </Reveal>
      </div>

      <div className={clsx(reduce ? "space-y-8 px-6 pb-20 sm:px-12 lg:px-16" : "h-[220vh]")}>
        <div className={clsx(!reduce && "sticky top-24")}>
          <div className="mx-auto grid max-w-[70rem] gap-8 px-6 sm:px-12 lg:grid-cols-[1fr_1.1fr] lg:px-16">
            <ol className="space-y-3">
              {CONTINUITY_STEPS.map((step, i) => (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    className={clsx(
                      "w-full rounded-xl border px-4 py-3 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                      i === active ? "border-brand bg-brand-soft" : "border-transparent bg-transparent hover:bg-surface",
                    )}
                    aria-current={i === active ? "step" : undefined}
                  >
                    <span className="text-xs font-medium tracking-wide text-muted uppercase">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="mt-1 block text-base font-semibold tracking-[-0.02em]">{step.title}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-ink-2">{step.body}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="card flex min-h-[18rem] flex-col justify-between p-6 lg:min-h-[22rem]" aria-live="polite">
              <p className="text-xs font-medium tracking-wide text-muted uppercase">Stage</p>
              <motion.div
                key={CONTINUITY_STEPS[active].id}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
              >
                <h3 className="text-2xl font-semibold tracking-[-0.03em]">{CONTINUITY_STEPS[active].title}</h3>
                <p className="mt-3 max-w-[36ch] text-base leading-relaxed text-ink-2">{CONTINUITY_STEPS[active].body}</p>
              </motion.div>
              <svg viewBox="0 0 320 80" className="mt-6 w-full text-brand" aria-hidden>
                <path
                  d="M8 60 C 50 60, 50 20, 90 20 S 130 60, 170 60 S 210 20, 250 20 S 290 60, 312 60"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  opacity="0.35"
                />
                {CONTINUITY_STEPS.map((_, i) => (
                  <circle
                    key={i}
                    cx={8 + i * 76}
                    cy={i % 2 === 0 ? 60 : 20}
                    r={i === active ? 6 : 4}
                    className={i === active ? "fill-brand" : "fill-ghost"}
                  />
                ))}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
