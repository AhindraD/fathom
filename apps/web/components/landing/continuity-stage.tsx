"use client";

import { motion, useReducedMotion } from "motion/react";

const W = 640;
const H = 280;

/** Scroll-stage illustrations: each continuity step morphs a different research metaphor. */
const SCENES = [
  {
    // Discover — terrain + rising bars
    area: "M40 220 L80 180 140 200 200 120 260 150 320 90 380 130 440 70 500 110 560 95 600 220 Z",
    line: "M40 200 C120 160, 180 210, 260 140 S380 80, 460 120 S560 90, 600 150",
    bars: [0.35, 0.55, 0.42, 0.78, 0.5, 0.9, 0.62, 0.7],
  },
  {
    // Compare — three instrument paths
    area: "M40 240 L600 240 L600 250 L40 250 Z",
    line: "M40 180 C140 160, 220 200, 320 140 S480 100, 600 120",
    lineB: "M40 210 C160 190, 260 230, 360 170 S500 150, 600 160",
    lineC: "M40 150 C150 170, 240 120, 340 160 S480 90, 600 110",
    bars: [],
  },
  {
    // Impact — stacked allocation bands
    area: "M80 220 L160 220 160 100 80 100 Z M200 220 L280 220 280 140 200 140 Z M320 220 L400 220 400 80 320 80 Z M440 220 L520 220 520 160 440 160 Z",
    line: "M80 100 L520 80",
    bars: [0.55, 0.4, 0.72, 0.35],
  },
  {
    // Review — quote vs fill steps
    area: "M60 200 L180 200 180 120 60 120 Z M220 200 L340 200 340 150 220 150 Z M380 200 L560 200 560 90 380 90 Z",
    line: "M60 120 L560 90",
    bars: [0.45, 0.3, 0.7],
  },
  {
    // Revisit — loop returning to research
    area: "M120 200 C120 120, 280 80, 360 120 S520 200, 400 220 S160 240, 120 200 Z",
    line: "M140 180 C200 100, 360 90, 460 150 S420 230, 280 220 S120 220, 140 180",
    bars: [],
  },
] as const;

export function ContinuityStage({ active }: { active: number }) {
  const reduce = useReducedMotion();
  const scene = SCENES[Math.min(active, SCENES.length - 1)];
  const ease = [0.23, 1, 0.32, 1] as const;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-sunken/80 p-4 sm:p-5">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_50%_at_70%_15%,rgb(94_184_255/0.1),transparent_65%),radial-gradient(50%_45%_at_25%_80%,rgb(31_166_160/0.1),transparent_70%)]"
      />
      <svg viewBox={`0 0 ${W} ${H}`} className="relative h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="stage-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-sky)" stopOpacity="0.35" />
            <stop offset="0.55" stopColor="var(--color-brand)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--color-brand-deep)" stopOpacity="0.04" />
          </linearGradient>
          <linearGradient id="stage-stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="var(--color-sky)" />
            <stop offset="1" stopColor="var(--color-brand)" />
          </linearGradient>
          <linearGradient id="stage-stroke-sky" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="var(--color-sky)" stopOpacity="0.95" />
            <stop offset="1" stopColor="var(--color-sky)" stopOpacity="0.55" />
          </linearGradient>
        </defs>

        {/* Baseline grid */}
        {[0.25, 0.5, 0.75].map((g) => (
          <line
            key={g}
            x1="40"
            x2="600"
            y1={40 + g * 180}
            y2={40 + g * 180}
            stroke="var(--color-line)"
            strokeWidth="1"
            opacity="0.55"
          />
        ))}

        <motion.path
          key={`area-${active}`}
          d={scene.area}
          fill="url(#stage-fill)"
          initial={reduce ? false : { opacity: 0, pathLength: 0.85 }}
          animate={{ opacity: 1, pathLength: 1 }}
          transition={{ duration: 0.55, ease }}
        />

        <motion.path
          key={`line-${active}`}
          d={scene.line}
          fill="none"
          stroke="url(#stage-stroke)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduce ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease }}
        />

        {"lineB" in scene && scene.lineB ? (
          <motion.path
            key={`lineB-${active}`}
            d={scene.lineB}
            fill="none"
            stroke="url(#stage-stroke-sky)"
            strokeWidth="2.25"
            strokeDasharray="5 7"
            strokeLinecap="round"
            initial={reduce ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 0.9 }}
            transition={{ duration: 0.75, ease, delay: 0.05 }}
          />
        ) : null}

        {"lineC" in scene && scene.lineC ? (
          <motion.path
            key={`lineC-${active}`}
            d={scene.lineC}
            fill="none"
            stroke="var(--color-brand-light)"
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={reduce ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 0.9 }}
            transition={{ duration: 0.8, ease, delay: 0.08 }}
          />
        ) : null}

        {scene.bars.map((h, i) => {
          const n = scene.bars.length;
          const gap = 520 / n;
          const x = 60 + i * gap + gap * 0.15;
          const bw = gap * 0.55;
          const bh = h * 140;
          const sky = i % 2 === 1;
          return (
            <motion.rect
              key={`bar-${active}-${i}`}
              x={x}
              width={bw}
              rx="6"
              fill={sky ? "var(--color-sky)" : "var(--color-brand)"}
              initial={reduce ? false : { y: 220, height: 0, opacity: 0 }}
              animate={{ y: 220 - bh, height: bh, opacity: 0.5 + h * 0.4 }}
              transition={{ duration: 0.45, ease, delay: reduce ? 0 : i * 0.04 }}
            />
          );
        })}

        <motion.circle
          key={`dot-${active}`}
          cx={80 + active * 120}
          cy={48}
          r="5"
          fill="var(--color-sky)"
          initial={reduce ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.35, ease }}
        />
      </svg>
    </div>
  );
}
