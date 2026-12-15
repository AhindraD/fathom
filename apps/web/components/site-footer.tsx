import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND, TAGLINE } from "@/lib/brand";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-canvas-deep" data-testid="site-footer">
      <div className="mx-auto flex max-w-[70rem] flex-col gap-8 px-6 py-16 sm:px-12 lg:flex-row lg:items-end lg:justify-between lg:px-16">
        <div>
          <p className="text-2xl font-semibold tracking-[-0.04em]">{BRAND}</p>
          <p className="mt-2 max-w-[40ch] text-sm leading-relaxed text-ink-2">{TAGLINE}</p>
          <p className="mt-4 max-w-[44ch] text-xs leading-relaxed text-muted">
            Research preview only. Not investment advice. Live trading stays off until each instrument and route is
            verified.
          </p>
        </div>
        <Link
          href="/discover"
          className="pressable btn-glass inline-flex h-11 w-fit items-center gap-2 rounded-xl px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Enter Explore
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
    </footer>
  );
}
