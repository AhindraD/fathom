"use client";

import { useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { useEffect, useRef, type CSSProperties, type RefObject } from "react";

const BRIGHT = "#b8fff8";
const GREY = "#4a5d6a";
const BANDS = ["#3dcec6", "#1fa6a0", "#0b6e6b", "#0e1a1c"];

const hash = (n: number) => (Math.imul(n, 2654435761) >>> 0) / 4294967296;

export function PixelObject({ map, className }: { map: string[]; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref as unknown as RefObject<HTMLElement>,
    offset: ["start end", "center 0.55"],
  });
  const write = (v: number) => ref.current?.style.setProperty("--p", String(reduce ? 1 : Math.round(v * 1000) / 1000));
  useMotionValueEvent(scrollYProgress, "change", write);
  useEffect(() => {
    write(scrollYProgress.get());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount sync only
  }, [reduce]);

  const rows = map.length;
  const cols = Math.max(...map.map((r) => r.length));
  const cx = (cols - 1) / 2;
  const cy = (rows - 1) / 2;
  const maxDist = Math.sqrt(cx * cx + cy * cy) || 1;
  const cells: { r: number; c: number; fill: string }[] = [];
  map.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch === "#") {
        cells.push({
          r,
          c,
          fill: BANDS[Math.min(BANDS.length - 1, Math.floor(((c + r * 0.4) / (cols + rows * 0.4)) * BANDS.length))],
        });
      } else if (ch === "o") cells.push({ r, c, fill: BRIGHT });
      else if (ch === "g") cells.push({ r, c, fill: GREY });
    }),
  );

  return (
    <svg
      ref={ref}
      viewBox={`-1 -1 ${cols + 2} ${rows + 2}`}
      shapeRendering="crispEdges"
      className={className}
      style={{ "--p": 1 } as CSSProperties}
      aria-hidden
    >
      {cells.map(({ r, c, fill }, i) => {
        const dist = Math.sqrt((c - cx) ** 2 + (r - cy) ** 2);
        const dx = Math.round((hash(i + 1) - 0.5) * 140) / 10;
        const dy = Math.round((hash(i + 101) - 0.5) * 140) / 10;
        const delay = Math.round(((dist / maxDist) * 0.4 + hash(i + 7) * 0.15) * 1000) / 1000;
        return (
          <rect
            key={i}
            x={c}
            y={r}
            width="1.02"
            height="1.02"
            fill={fill}
            className="pixel-cell"
            style={{ "--dx": dx, "--dy": dy, "--delay": delay } as CSSProperties}
          />
        );
      })}
    </svg>
  );
}

export const PIXEL_HEATMAP = [
  "................",
  "....####........",
  "...######.......",
  "..###oo###......",
  ".###oooo###.....",
  ".##oooooo##.....",
  ".###oooo###.....",
  "..###oo###......",
  "...######.......",
  "....####........",
];

export const PIXEL_COMPARE = [
  "................",
  "...##....##.....",
  "..####..####....",
  ".##gg##.##oo##...",
  ".##gg##.##oo##...",
  ".##gg##.##oo##...",
  "..####..####....",
  "...##....##.....",
];

export const PIXEL_PORTFOLIO = [
  "................",
  "......##........",
  ".....##g#.......",
  "....##gg##......",
  "...##oooo##.....",
  "..##oooooo##....",
  ".############...",
  ".############...",
];

export const PIXEL_SIM = [
  "................",
  "....######......",
  "...##....##.....",
  "...##..oo##.....",
  "...##.oo.##.....",
  "...##oo..##.....",
  "...##....##.....",
  "....######......",
];

export const PIXEL_TRADE = [
  "................",
  "......##........",
  ".....##o#.......",
  "....##oo##......",
  "...##oooo##.....",
  "..##########....",
  "....##..##......",
  "....##..##......",
];
