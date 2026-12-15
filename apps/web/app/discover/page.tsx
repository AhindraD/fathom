import Link from "next/link";

/** Placeholder until CP-04 discovery ships. */
export default function DiscoverPage() {
  return (
    <div className="mx-auto flex w-full max-w-[40rem] flex-1 flex-col justify-center px-6 py-24">
      <p className="text-xs font-medium tracking-wide text-muted uppercase">Explore · placeholder</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em]">Discover arrives at CP-04</h1>
      <p className="mt-3 text-base leading-relaxed text-ink-2">
        Heatmaps, ranked tables and evidence drawers will land here with fixture-first market data. No wallet is
        required to explore.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex w-fit text-sm font-medium text-brand underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand hover:underline"
      >
        Back to Fathom
      </Link>
    </div>
  );
}
