import { MODES } from "@/lib/fixtures/landing";
import { Reveal } from "./reveal";

export function Modes() {
  return (
    <section className="mx-auto w-full max-w-[70rem] px-6 py-20 sm:px-12 lg:px-16" data-testid="modes">
      <Reveal>
        <h2 className="max-w-[18ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.04em]">
          Explore, Paper and Live stay separate
        </h2>
        <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-ink-2">
          Server policy enforces what each mode may do. A paper intent can never reach signing or submission.
        </p>
      </Reveal>
      <div className="mt-8 grid gap-3 md:grid-cols-3">
        {MODES.map((mode, i) => (
          <Reveal key={mode.id} delay={i * 0.05}>
            <div className="rounded-xl border border-line bg-surface px-5 py-6">
              <p className="font-mono text-xs font-semibold tracking-[0.14em] text-brand uppercase">{mode.title}</p>
              <p className="mt-3 text-sm leading-relaxed text-ink-2">{mode.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
