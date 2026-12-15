import { NVIDIA_HONESTY } from "@/lib/fixtures/landing";
import { Reveal } from "./reveal";

export function Honesty() {
  return (
    <section className="mx-auto w-full max-w-[70rem] px-6 py-20 sm:px-12 lg:px-16" data-testid="honesty" data-fixture={NVIDIA_HONESTY.fixtureId}>
      <Reveal>
        <p className="text-xs font-medium tracking-wide text-muted uppercase">{NVIDIA_HONESTY.asOfLabel}</p>
        <h2 className="mt-2 max-w-[22ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.04em]">
          Same ticker, three different instruments
        </h2>
        <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-ink-2">
          NVIDIA can appear as a listed share, a tokenized tracker and a perpetual. Fathom keeps units, sessions and
          issuers separate. {NVIDIA_HONESTY.missingReferenceReason}
        </p>
      </Reveal>
      <div className="mt-8 grid gap-3 md:grid-cols-3">
        {NVIDIA_HONESTY.instruments.map((row, i) => (
          <Reveal key={row.kind} delay={i * 0.06}>
            <article className="card flex h-full flex-col p-5">
              <p className="text-xs font-medium tracking-wide text-muted uppercase">{row.kind}</p>
              <h3 className="mt-2 font-mono text-xl font-semibold tracking-tight">{row.symbol}</h3>
              <dl className="mt-4 space-y-2 text-sm">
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
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
