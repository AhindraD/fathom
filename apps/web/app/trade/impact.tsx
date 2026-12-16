"use client";

import Link from "next/link";

/** Portfolio impact needs a real portfolio. This hands the quoted notional to the stress test instead of inventing an account. */
export function Impact({ asset, amount, estimated }: { asset: "SOL" | "USDC"; amount: string; estimated?: string }) {
  const usd = Number(asset === "USDC" ? amount : estimated);
  const valid = Number.isFinite(usd) && usd > 0;
  return (
    <section className="mb-6 rounded-2xl border border-line bg-surface p-5" aria-label="Portfolio impact">
      <h2 className="text-xl font-semibold">Portfolio impact</h2>
      {valid ? (
        <p className="mt-2 text-sm text-ink-2">
          This review is about ${usd.toFixed(2)} of SOL exposure.{" "}
          <Link href={"/simulator?buy=" + encodeURIComponent(usd.toFixed(2))} className="font-semibold text-brand underline">
            Compare it with your holdings in the stress test →
          </Link>
        </p>
      ) : (
        <p role="status" className="mt-2 text-sm text-ink-2">
          Get a live quote to size this review. Your holdings come from a wallet lookup on Portfolio, not from a sample account.
        </p>
      )}
    </section>
  );
}
