"use client";

import Link from "next/link";
import { BRAND } from "@/lib/brand";

const LINKS = [
  { label: "Discover", href: "/discover" },
  { label: "Research", href: "/research" },
  { label: "Portfolio", href: "/portfolio" },
  { label: "Alerts", href: "/alerts" },
  { label: "Reports", href: "/reports" },
  { label: "Simulator", href: "/simulator" },
  { label: "Trade", href: "/trade" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[70rem] items-center justify-between gap-1 px-2 sm:px-8">
        <Link
          href="/"
          className="text-base font-semibold tracking-[-0.03em] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {BRAND}
        </Link>
        <nav aria-label="Primary" className="flex items-center gap-0 sm:gap-1">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex h-8 items-center rounded-lg px-1 text-[0.6875rem] text-ink-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-2.5 sm:text-[0.8125rem] [@media(hover:hover)]:hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
          <span className="ml-1 hidden rounded-lg bg-brand-soft px-2.5 py-1 font-mono text-[0.6875rem] font-semibold tracking-wide text-brand-light uppercase sm:ml-2 sm:inline">
            Explore
          </span>
        </nav>
      </div>
    </header>
  );
}
