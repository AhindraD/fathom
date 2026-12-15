import { MODES } from "@/lib/fixtures/landing";
import { Reveal } from "./reveal";

export function Modes() {
  return (
    <section className="border-t border-line/60" data-testid="modes">
      <div className="mx-auto w-full max-w-[70rem] px-6 py-20 sm:px-12 lg:px-16">
        <Reveal>
          <p className="text-xs font-medium tracking-[0.14em] text-brand uppercase">Permissions</p>
          <h2 className="mt-2 max-w-[18ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.04em]">
            Explore, Paper and Live stay separate
          </h2>
          <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-ink-2">
            Server policy enforces what each mode may do. A paper intent can never reach signing or submission.
          </p>
        </Reveal>
        <div className="mt-10 grid gap-3 md:grid-cols-3">
          {MODES.map((mode, i) => (
            <Reveal key={mode.id} delay={i * 0.05}>
              <div className="relative overflow-hidden rounded-2xl border border-line bg-surface px-5 py-6">
                <div
                  aria-hidden
                  className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-brand/10 blur-2xl"
                />
                <p className="relative font-mono text-xs font-semibold tracking-[0.14em] text-brand uppercase">
                  {mode.title}
                </p>
                <p className="relative mt-3 text-sm leading-relaxed text-ink-2">{mode.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
