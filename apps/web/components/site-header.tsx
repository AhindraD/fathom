"use client";

import Link from "next/link";
import { BRAND } from "@/lib/brand";

const LINKS = [
  { label: "How it works", href: "/#how" },
  { label: "Discover", href: "/discover" },
  { label: "Portfolio", href: "/portfolio" },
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
        <nav aria-label="Primary" className="flex items-center gap-1">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex h-8 items-center rounded-lg px-1 sm:px-3 text-[0.8125rem] text-ink-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [@media(hover:hover)]:hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
          <span className="ml-2 hidden rounded-lg bg-brand-soft px-2.5 py-1 font-mono text-[0.6875rem] font-semibold tracking-wide text-brand uppercase sm:inline">
            Explore
          </span>
        </nav>
      </div>
    </header>
  );
}
