/** Marketing landing copy and comparison content. */

export const CONTINUITY_STEPS = [
  {
    id: "discover",
    title: "Discover",
    body: "Start from a heatmap or ranked table. Change the range; chart, volume and table stay aligned.",
  },
  {
    id: "compare",
    title: "Compare instruments",
    body: "Separate a share, a tokenized tracker and a perpetual. Units, sessions and issuers stay distinct.",
  },
  {
    id: "impact",
    title: "See portfolio impact",
    body: "Preview allocation and stress under one market snapshot before anything is signed.",
  },
  {
    id: "review",
    title: "Paper or Live review",
    body: "Paper never signs. Live shows route effects, fees and portfolio delta, then waits for your approval.",
  },
  {
    id: "revisit",
    title: "Revisit research",
    body: "Open the same chart context from a holding after the ledger reconciles.",
  },
] as const;

export const MODES = [
  {
    id: "explore",
    title: "Explore",
    body: "Public research and charts. No wallet prompt.",
  },
  {
    id: "paper",
    title: "Paper",
    body: "Virtual balances and replay. Never signs or relays a transaction.",
  },
  {
    id: "live",
    title: "Live",
    body: "Wallet review of exact terms before approval.",
  },
] as const;

export const CAPABILITIES = [
  {
    id: "discover",
    title: "Discover",
    body: "Heatmaps, ranked markets and evidence drawers that keep range and source.",
    href: "/discover",
    cta: "Open Discover",
  },
  {
    id: "research",
    title: "Research",
    body: "After Hours, funding and instrument comparisons with explicit gaps.",
    href: "/research",
    cta: "Open Research",
  },
  {
    id: "portfolio",
    title: "Portfolio",
    body: "Cash-flow-aware holdings that reopen the same research context.",
    href: "/portfolio",
    cta: "Open Portfolio",
  },
  {
    id: "simulator",
    title: "Simulator",
    body: "Paper fills, costs and stress before you commit funds.",
    href: "/simulator",
    cta: "Open Simulator",
  },
  {
    id: "trade",
    title: "Trade",
    body: "Indicative quotes and unsigned devnet review. Signing stays off.",
    href: "/trade",
    cta: "Open Trade",
  },
] as const;
