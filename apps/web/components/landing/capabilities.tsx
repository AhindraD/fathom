import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { CAPABILITIES } from "@/lib/fixtures/landing";
import { PIXEL_COMPARE, PIXEL_HEATMAP, PIXEL_PORTFOLIO, PIXEL_SIM, PixelObject } from "./pixel-object";
import { Reveal } from "./reveal";

const MAPS = [PIXEL_HEATMAP, PIXEL_COMPARE, PIXEL_PORTFOLIO, PIXEL_SIM];

export function Capabilities() {
  return (
    <section className="mx-auto w-full max-w-[70rem] px-6 py-20 sm:px-12 lg:px-16" data-testid="capabilities">
      <Reveal>
        <h2 className="max-w-[20ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.04em]">
          Doors into the workspace
        </h2>
        <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-ink-2">
          Each path shares instrument identity, timestamps and risk calculations. Routes below are placeholders until
          their checkpoints land.
        </p>
      </Reveal>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CAPABILITIES.map((cap, i) => (
          <Reveal key={cap.id} delay={i * 0.06}>
            <Link
              href={cap.href}
              className="card group flex h-full flex-col p-5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [@media(hover:hover)]:hover:border-ghost"
            >
              <div className="grid h-24 place-items-center">
                <PixelObject map={MAPS[i]} className="h-20 w-20" />
              </div>
              <h3 className="mt-3 text-base font-semibold tracking-[-0.02em]">{cap.title}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{cap.body}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-ink-2 transition-colors duration-150 group-hover:text-ink">
                {cap.cta}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
