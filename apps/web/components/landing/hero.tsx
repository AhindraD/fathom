"use client";

import { ArrowRight } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import Link from "next/link";
import { useRef, type CSSProperties } from "react";
import { BRAND, HERO_HEADLINE, HERO_SUPPORT } from "@/lib/brand";
import { DepthField } from "./depth-field";

const rise = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const contentY = useTransform(p, [0, 1], [0, reduce ? 0 : -90]);
  const contentO = useTransform(p, [0, 0.65], [1, reduce ? 1 : 0]);
  const bgY = useTransform(p, [0, 1], [0, reduce ? 0 : 220]);
  const bgO = useTransform(p, [0, 1], [1, reduce ? 1 : 0.4]);

  return (
    <section
      ref={ref}
      className="relative isolate -mt-[calc(3.5rem+1px)] flex min-h-svh flex-col overflow-hidden pt-[calc(3.5rem+1px)]"
      data-testid="hero"
    >
      <div className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_78%,transparent)]">
        <motion.div className="absolute inset-0" style={{ y: bgY, opacity: bgO }}>
          <DepthField className="h-full w-full scale-105 blur-[0.08rem]" />
        </motion.div>
      </div>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[75%] bg-[radial-gradient(55%_60%_at_50%_-8%,rgb(31_166_160/0.18),rgb(11_110_107/0.06)_45%,transparent_75%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[45%] bg-[radial-gradient(22%_50%_at_50%_-10%,rgb(255_255_255/0.55),transparent_80%)]"
      />
      <div aria-hidden className="hero-grain pointer-events-none absolute inset-0 -z-10" />

      <motion.div
        style={{ y: contentY, opacity: contentO }}
        className="mx-auto flex w-full max-w-[70rem] flex-1 flex-col items-center px-6 pt-[clamp(3.5rem,14vh,9.5rem)] text-center sm:px-8"
      >
        <p className="rise text-sm font-semibold tracking-[0.18em] text-brand uppercase" style={rise(0)} data-testid="hero-brand">
          {BRAND}
        </p>
        <h1
          className="rise mt-3 max-w-[16ch] text-[clamp(2.5rem,min(6.8vw,10vh),5.5rem)] leading-[0.98] font-medium tracking-[-0.045em] text-balance"
          style={rise(60)}
        >
          {HERO_HEADLINE}
        </h1>
        <p className="rise mt-[clamp(1rem,2.8vh,1.75rem)] max-w-[48ch] text-[0.9375rem] leading-relaxed text-pretty text-ink-2 sm:text-base" style={rise(140)}>
          {HERO_SUPPORT}
        </p>
        <div data-depth-ceiling className="rise mt-[clamp(1.25rem,4vh,2.25rem)] flex flex-wrap items-center justify-center gap-3" style={rise(220)}>
          <Link
            href="/discover"
            className="pressable btn-glass inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Explore markets
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
          <Link
            href="/#how"
            className="pressable inline-flex h-10 items-center rounded-xl bg-raised/70 px-5 text-sm font-medium text-ink ring-1 ring-line backdrop-blur-md transition-[background-color,transform] duration-150 ring-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [@media(hover:hover)]:hover:bg-raised"
          >
            How it works
          </Link>
        </div>
        <div className="rise mt-auto pb-[clamp(1.5rem,5vh,3rem)] pt-[clamp(2rem,8vh,4rem)]" style={rise(300)}>
          <p className="text-xs font-medium text-muted">Research preview · fixtures until live feeds are enabled</p>
        </div>
      </motion.div>
    </section>
  );
}
