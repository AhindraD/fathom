"use client";

import { clsx } from "clsx";
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { useRef, useState } from "react";
import { CONTINUITY_STEPS } from "@/lib/fixtures/landing";
import { ContinuityStage } from "./continuity-stage";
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
    <section
      id="how"
      ref={ref}
      className="relative border-t border-line/60"
      data-testid="continuity"
      data-fixture="landing-preview-v1/continuity"
    >
      <div className="mx-auto max-w-[70rem] px-6 py-20 sm:px-12 lg:px-16">
        <Reveal>
          <p className="text-xs font-medium tracking-[0.14em] text-brand uppercase">How it works</p>
          <h2 className="mt-2 max-w-[18ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.04em]">
            One continuous loop
          </h2>
          <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-ink-2">
            From discovery to a reconciled holding without losing the research context. Scroll — the stage morphs with
            each step.
          </p>
        </Reveal>
      </div>

      <div className={clsx(reduce ? "space-y-8 px-6 pb-20 sm:px-12 lg:px-16" : "h-[260vh]")}>
        <div className={clsx(!reduce && "sticky top-20")}>
          <div className="mx-auto grid max-w-[70rem] gap-8 px-6 pb-16 sm:px-12 lg:grid-cols-[0.95fr_1.15fr] lg:items-start lg:px-16">
            <ol className="space-y-2">
              {CONTINUITY_STEPS.map((step, i) => (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    className={clsx(
                      "w-full rounded-xl border px-4 py-3 text-left transition-[border-color,background-color,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                      i === active
                        ? "border-brand/60 bg-brand-soft scale-[1.01]"
                        : "border-transparent bg-transparent hover:bg-surface/80",
                    )}
                    aria-current={i === active ? "step" : undefined}
                  >
                    <span className="font-mono text-[0.7rem] font-semibold tracking-wide text-brand uppercase">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="mt-1 block text-base font-semibold tracking-[-0.02em]">{step.title}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-ink-2">{step.body}</span>
                  </button>
                </li>
              ))}
            </ol>

            <div className="space-y-4" aria-live="polite">
              <div className="flex items-end justify-between gap-3">
                <motion.div
                  key={CONTINUITY_STEPS[active].id}
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
                >
                  <p className="text-xs font-medium tracking-wide text-muted uppercase">Stage</p>
                  <h3 className="mt-1 text-2xl font-semibold tracking-[-0.03em]">{CONTINUITY_STEPS[active].title}</h3>
                </motion.div>
                <p className="font-mono text-xs text-muted">
                  {active + 1}/{CONTINUITY_STEPS.length}
                </p>
              </div>
              <ContinuityStage active={active} />
              <p className="max-w-[42ch] text-sm leading-relaxed text-ink-2">{CONTINUITY_STEPS[active].body}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
