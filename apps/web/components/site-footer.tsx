import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND, TAGLINE } from "@/lib/brand";

const LONG_TAIL = "https://superteam.fun/earn/hackathon/long-tail#tracks-section";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-canvas-deep" data-testid="site-footer">
      <div className="mx-auto flex max-w-[70rem] flex-col gap-10 px-6 py-16 sm:px-12 lg:flex-row lg:items-end lg:justify-between lg:px-16">
        <div>
          <p className="text-2xl font-semibold tracking-[-0.04em]">{BRAND}</p>
          <p className="mt-2 max-w-[40ch] text-sm leading-relaxed text-ink-2">{TAGLINE}</p>
          <p className="mt-4 max-w-[44ch] text-xs leading-relaxed text-muted">
            Not investment advice. Review every cost and route before you approve a transaction.
          </p>
        </div>

        <div className="flex flex-col gap-5 sm:items-end">
          <a
            href={LONG_TAIL}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex w-fit items-center gap-3 rounded-xl border border-line/80 bg-surface/60 px-3.5 py-2.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [@media(hover:hover)]:hover:border-brand/40 [@media(hover:hover)]:hover:bg-raised"
            aria-label="Long Tail CoinGecko hackathon tracks on Superteam Earn"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local SVG mark */}
            <img src="/coingecko-mark.svg" alt="" width={28} height={28} className="h-7 w-7 shrink-0" />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="text-[0.6875rem] font-medium tracking-[0.12em] text-muted uppercase">
                Superteam Earn
              </span>
              <span className="text-sm font-semibold text-ink transition-colors group-hover:text-brand-light">
                Long Tail · CoinGecko
              </span>
            </span>
          </a>

          <Link
            href="/discover"
            className="pressable btn-glass inline-flex h-11 w-fit items-center gap-2 rounded-xl px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Enter Explore
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </footer>
  );
}
