/**
 * Labeled fixture content for the marketing landing (D09).
 * Replace with live discovery / research payloads at CP-04+; keep the same section IDs.
 */

export const LANDING_FIXTURE_ID = "landing-preview-v1";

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

/** NVIDIA honesty fixture: missing reference suppresses premium (FT-05). */
export const NVIDIA_HONESTY = {
  fixtureId: `${LANDING_FIXTURE_ID}/nvidia-honesty`,
  asOfLabel: "Fixture · weekend session",
  instruments: [
    {
      kind: "Reference share",
      symbol: "NVDA",
      unit: "USD / share",
      session: "US regular · closed",
      mark: "—",
      note: "Licensed reference unavailable in this preview.",
      premium: null as string | null,
    },
    {
      kind: "Tokenized tracker",
      symbol: "NVDAx",
      unit: "USD / displayed unit",
      session: "Solana · continuous",
      mark: "102.40",
      note: "Issuer mint with scaled UI amount.",
      premium: null as string | null,
    },
    {
      kind: "Perpetual",
      symbol: "NVDA-PERP",
      unit: "USD mark / contract",
      session: "Venue · 24h",
      mark: "101.85",
      note: "Funding and leverage apply; not ownership of the share.",
      premium: null as string | null,
    },
  ],
  missingReferenceReason: "Without a verified reference price, premium is hidden.",
} as const;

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
    body: "Wallet review of exact terms. Off until each mint and route is proven.",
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
] as const;

export const BUILT_WITH = [
  { name: "Solana", href: "https://solana.com" },
  { name: "CoinGecko", href: "https://www.coingecko.com/en/api" },
  { name: "Jupiter", href: "https://jup.ag" },
  { name: "Helius", href: "https://www.helius.dev" },
  { name: "Phoenix", href: "https://www.phoenix.trade" },
] as const;

/** CP-04+ replacement map: section → future data owner. */
export const LANDING_DATA_HANDOFF = {
  continuity: "Static copy until product tours exist; no market feed required.",
  honesty: "Replace NVIDIA_HONESTY with CP-05/06 comparison snapshots.",
  capabilities: "Keep routes; wire availability from capability policy.",
  builtWith: "Attribution strings only; no live partner APIs on the landing.",
} as const;
