# Fathom · Technology stack and module ownership

The pnpm workspace is installed. See the lockfile for pins and PROGRESS for verified capabilities. Docker PostgreSQL 17 and Drizzle own persistence. Planned integrations below remain subject to their checkpoint gates.

**Current scope · 16 December 2026.** Execution development targets Solana devnet only. Mainnet stays research-only. Unsigned inspection and execution development use devnet. No mainnet funding or execution proof is required. Keep signing and submission disabled until the devnet review and authorization gates pass.

 PerpsHackSolana provides a workflow reference. Its Anchor program, Rust toolchain and SQLite receipt service solve a different problem.

| Layer or proposed path | Default | Responsibility and boundary |
|---|---|---|
| Workspace | Node.js 24, pnpm workspaces, strict TypeScript, ESLint | Pin exact compatible versions, one lockfile, reproducible scripts. |
| apps/web | Next.js App Router, React, Tailwind CSS, motion | Routes, accessible controls, marketing landing, client-only charts and wallet approval. Server routes enforce sessions and policy. |
| apps/web presentation | Dark depth-clarity tokens, stepped parabolic WebGL DepthField, scroll Reveal, continuity stage graphs, pixel assemble | Brand and landing atmosphere only. Progressive enhancement: no WebGL draws nothing; reduced motion uses a still frame. Never mixes into analytics or execution. |
| packages/contracts | TypeScript and Zod | Versioned records, units, capability errors and wire validation. No server imports. |
| packages/analytics | Decimal arithmetic and pure TypeScript | Prices, returns, indicators, stress, funding and look-through. No SDKs, clocks, databases or UI dependencies. |
| packages/portfolio | Event normalization and ledger rules | Cash-flow classification, lot accounting, reconciliation and coverage. |
| packages/markets | Typed reader interfaces and provider adapters | CoinGecko, xStocks, Massive and FMP. Validate payloads at entry and expose normalized observations. |
| packages/solana | Wallet Standard, Solana Kit and typed RPC | Cluster, account data, Token-2022 scaling, message inspection and confirmation. Isolate SDK-specific transaction types. |
| packages/execution | Jupiter Swap V2, Phoenix Rise adapter, separate paper implementation | Quote, validate, approve, submit and reconcile. Paper cannot import live transport. |
| packages/storage | PostgreSQL, migrations and repository interfaces | Immutable event identities, snapshots, private settings, outbox. Temporary DB per integration run. |
| apps/worker | Node process, PostgreSQL jobs and optional Redis | Backfills, reports, alerts, rate limits and recovery. Cache never owns balances. |
| Charts | TradingView Lightweight Charts and Apache ECharts | Price series, overlays and research dashboards. Include attribution, units and equivalent tables. |
| Optional services | Google Gemini structured outputs, Web Push | Evidence-based narration and opt-in notifications. Neither controls transactions. |
| Verification | Vitest, Playwright Chromium, Docker Compose for local services | Unit, provider contract, persistence, browser and opt-in external smoke suites. |

## Dependency direction and configuration

Apps compose domain services and inject adapters. Pure packages depend inward on contracts. Adapters may depend on contracts and vendor SDKs. Prevent browser imports of server configuration and privileged clients. Prefer a feature folder over creating a package for a single component. No separate microservice or custom Solana program is planned.

The root .env.local is the intended private source. At bootstrap explicitly test root loading for web and worker commands in the workspace. Tests inject dummy values. A blank value means unavailable. Never expose private values with NEXT_PUBLIC prefixes.

| Configuration names | Use |
|---|---|
| COINGECKO_API_KEY, COINGECKO_API_PLAN | Match plan and Demo/Pro host. Probe capability before advertising it. |
| HELIUS_API_KEY, SOLANA_RPC_URL, SOLANA_WS_URL | SOLANA_WS_URL is an optional WebSocket endpoint for future subscriptions. Leave blank for current balance reads. Derive endpoints from Helius or use explicit URL overrides. Verify the cluster and redact full URLs. |
| JUPITER_API_KEY | Server-side managed quotes and execution. Separate live enablement required. |
| MASSIVE_API_KEY, FMP_API_KEY | Optional licensed equity data and fund holdings. |
| GOOGLE_API_KEY | Server-only Google Gemini key for CP-22 summaries. Deterministic explanations remain available. |
| DATABASE_URL, REDIS_URL | Local or hosted persistence and optional cache. No separate hosted provider keys needed for direct connections. |

Phoenix public reads and xStocks public metadata have no static key in this baseline. Phoenix user sessions use short-lived wallet authentication. Never store user signing material in configuration.

## Compatibility record

| Item | Selected pin / observation | Review date |
|---|---|---|
| Host | WSL2 Ubuntu on Linux 6.18 (x86_64) | 16 Dec 2026 |
| Node | v24.23.0 (nvm) | 16 Dec 2026 |
| pnpm | 12.26.0 via corepack/npm | 16 Dec 2026 |
| Next.js / React / React DOM | next 15.5.29, react 19.3.1, react-dom 19.3.1 | 16 Dec 2026 |
| Tailwind CSS | 4.3.5 via `@tailwindcss/postcss` 4.3.5 | 16 Dec 2026 |
| motion | 12.43.0 — landing parallax, Reveal, pixel scrub | 16 Dec 2026 |
| WebGL DepthField | Progressive enhancement; still frame under `prefers-reduced-motion`; no draw if WebGL unavailable | 16 Dec 2026 |
| Fonts | Manrope (sans), IBM Plex Mono | 16 Dec 2026 |
| Vitest / Playwright | vitest 3.2.7; @playwright/test 1.66.0; Chromium 1259 for e2e | 16 Dec 2026 |
| Wallet / tx / DB / charts | Deferred until their checkpoints | — |
| Credentials | All listed keys present in root `.env.local` as blank; ignored; not tracked | 16 Dec 2026 |
| Configured services | CoinGecko (demo-plan key, required), Solana RPC, Jupiter, FMP and PostgreSQL are configured in root `.env.local` (status only, never values). Helius, Massive, OpenAI and Redis are not used by the product. | 16 Dec 2026 |

### CoinGecko integration

- **Plan and host.** `COINGECKO_API_PLAN` picks the host and header: `demo` → `api.coingecko.com` with `x-cg-demo-api-key`; `basic`, `analyst`, `lite`, `pro`, `enterprise` → `pro-api.coingecko.com` with `x-cg-pro-api-key`. The key is server only.
- **Client.** `packages/markets/coingecko.ts` validates payloads with Zod, caches (markets 60 s, charts 300 s, static 1 h), dedupes in-flight requests, caps concurrency at 4 and cools down on 429 honoring `Retry-After`. Errors are `unconfigured|limited|unavailable|invalid` and never carry URLs or keys. Transport and clock are injected for tests.
- **Endpoints.** `/coins/markets`, `/coins/{id}/market_chart`, `/coins/{id}/market_chart/range` (daily, at most 91 days), `/coins/{id}`, `/onchain/networks/solana/trending_pools`, `/simple/token_price/solana`, `/simple/price`.
- **Limits.** Demo plan allows a modest monthly call budget and a low per-minute rate, so caching is part of correctness. Wallet pricing is capped at 300 funded mints in batches of 100.
- **Tooling.** `.cursor/mcp.json` lists CoinGecko's keyless MCP and Docs MCP, and `.cursor/skills/coingecko` holds the agent skill. They are development tooling and never called at runtime.
- **Probe.** `node packages/markets/probe-coingecko.mjs "<path?query>"` is read-only and never prints the key.

### Data sources by screen (D17)

| Screen | Source | Reader |
|---|---|---|
| Discover heatmap, table, chart | CoinGecko `/coins/markets`, `/coins/{id}/market_chart` | `packages/markets/coingecko.ts`, `/api/markets`, `/api/markets/chart` |
| Discover trending pools | CoinGecko onchain `/onchain/networks/solana/trending_pools` | `trendingPools`, `/api/onchain/trending`, flags in `lib/pools.ts` |
| Research and landing NVIDIA | CoinGecko `nvidia-xstock` (price, `platforms.solana` mint) and FMP `/stable/quote` for NVDA | `packages/markets/nvidia.ts`, `/api/research/nvidia` |
| Portfolio valuation | CoinGecko `/simple/token_price/solana` plus the SOL market price | `packages/portfolio/valuation.ts`, `/api/balances` |
| Paper trading | CoinGecko `/coins/solana/market_chart/range` over a fixed window | `lib/paper-path.ts`, `/api/paper/prices`, `/api/paper` |
| Landing copy | `apps/web/lib/landing-content.ts` (text only, no prices) | components/landing |

`FMP_API_KEY` is needed for the NVDA share reference. Without it the comparison is withheld, not estimated. The CoinGecko client accepts a loopback base URL from `FATHOM_TEST_COINGECKO_BASE` for e2e only.

Use a single tested runtime across web and worker. Recheck strict install, build, signing serialization and relevant tests when pins change.

## CP-02 workspace dependencies

The private @fathom/contracts package exposes TypeScript source to workspace consumers. Zod 4.6.7 validates wire records. TypeScript 5.9.3, Vitest 3.2.7, ESLint 9.39.5 and typescript-eslint 8.76.0 passed the offline gates. ESLint 9 is flagged deprecated by pnpm. Review a coordinated web and contracts lint upgrade separately.

CP-07 uses Solana Kit and addresses 8.6.0, token 0.18.0, token-2022 0.21.0 and Wallet Standard 1.1.1. The configured RPC override is devnet in the tested setup. Mainnet uses the Helius key when present. Both paths verify full genesis hashes before balance reads. No WebSocket credential required for manual reads.

## Docker database · DB-01

From the WSL checkout root with Docker running, copy .env.example to .env.local only for a fresh install. Run pnpm db:up to initialize blank local credentials, start PostgreSQL 17 on 127.0.0.1:5432 and apply migrations. The named volume fathom_pgdata persists across container replacements. The credentials are private. Preserve them alongside the volume. A changed password in the environment alone cannot rotate a previously initialized database.

The portfolio package owns schema.ts, db.ts and ledger.ts. Drizzle ORM with postgres.js runs server-side only. Run pnpm db:generate after schema changes, review generated SQL, then pnpm db:migrate. Stop with docker compose --env-file .env.local stop db. Back up before schema changes. Never remove the volume during normal shutdown.

Paper steps use /api/paper and a random HTTP-only cookie scoped to that endpoint. On the first Simulator visit per browser origin, valid legacy actions seed a new session. A known server session takes precedence. Remove only fathom.paper.synthetic-sol-dec26.v1 after a successful response. Browser profiles and origins do not share sessions. Clearing the cookie disconnects that browser from its anonymous history. This is local development storage and does not establish wallet authentication.

### Devnet swap venue (D18)

- **Pool.** Orca Whirlpool `3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt`, SOL/devUSDC, tick spacing 64. Same program id on every cluster (`whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc`). Orca's devnet test token mint is `BRjpCHtyQLNCo8gqRUr8jtdAj5AjPYQaoqbvcZiHok1k`.
- **Integration.** No Orca SDK. `packages/execution/orca.ts` hand-encodes the system, token, associated token and `swap` instructions with `@solana/kit` 8.6.0, derives tick array and oracle PDAs and decodes the pool account. Output is estimated by simulating the transaction, so no swap math is reimplemented.
- **Probe.** `node packages/execution/probe-orca.mjs <devnet-address> [amount] [buy]` builds and simulates the swap read-only (SOL in by default, devUSDC in with `buy`). It needs `SOLANA_RPC_URL` for devnet.

### Tracker verification reads (D20)

Mainnet is read-only here. `packages/execution/tracker.ts` reads one mint with `getAccountInfo` (jsonParsed, finalized) through the Helius mainnet endpoint built from `HELIUS_API_KEY`, validates it with zod and quotes both directions through Jupiter's order endpoint with `JUPITER_API_KEY`. The RPC client returns large integers (the multiplier effective time) as bigint, which the parser accepts. No new dependency.

### Perpetual market reads (D21)

`packages/markets/phoenix.ts` reads Phoenix's public REST API (`perp-api.phoenix.trade`) with no key. Responses are validated with zod, symbols are matched against a strict pattern before a request and each call has a 7 second timeout with redirects refused. The web route adds the FMP reference and a 5 second cache. Authenticated Phoenix sessions, the Rise SDK and WebSocket streams are not used yet.

### Phoenix account reads (D22)

`packages/markets/phoenix-account.ts` reads `GET /v1/trader/state/{authority}` (public, no session) and, for listed positions only, `GET /v1/view/exchange/market/{symbol}` for lot sizes. The web route accepts a validated address by POST and never caches it.

### Perpetual simulation (D23)

`packages/portfolio/perp.ts` is dependency free arithmetic over plain numbers. The web route reads the shared cached Phoenix state, walks the book with `packages/markets/phoenix.ts` and passes numbers to the portfolio package, so neither package imports the other.

### Alerts (D24)

Rule evaluation is pure in `packages/portfolio/alerts.ts`. The page reads only the existing public endpoints and keeps state in browser storage. A durable worker, a server table and web push arrive with CP-21b, after owner authentication exists.

### Reports (D27)

`packages/portfolio/report.ts` is pure and uses `zod` and WebCrypto only. `apps/web/lib/report-evidence.ts` adapts the existing endpoint payloads to evidence and reuses `alert-readings.ts` for SOL and the perp. No new dependency, table or environment variable in 22a. 22b (D28) adds `packages/portfolio/summary.ts` (pure acceptance rule), `apps/web/lib/gemini.ts` (REST call with injected transport, no SDK) and the route `api/reports/summary`. Environment: server-only `GOOGLE_API_KEY`, optional `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) and `SUMMARY_DAILY_CAP`. The test server sets `FATHOM_TEST_GEMINI_BASE` to a loopback stand-in. Compatibility gate: after any model change, run the live check in TESTING.

### Wallet sign-in, server alerts and the worker (D25)

Challenge text and the signature check live in `packages/solana` (`auth-message.ts` is browser safe, `auth.ts` uses `node:crypto`). Storage and compare and set live in `packages/portfolio/accounts.ts` over three new tables. Routes are thin: they take the owner from the session cookie, call the pure `evaluate` through `apps/web/lib/alert-run.ts` and never trust a body for identity. `scripts/alerts-worker.mjs` is a small Node process that calls the tick endpoint. Environment: `ALERTS_TICK_TOKEN` (32 or more characters, blank disables the tick), optional `AUTH_RATE_PER_MINUTE`, optional `FATHOM_URL` and `ALERTS_INTERVAL_MS` for the worker.

### Browser push (D26)

`web-push` 4.0.0 is the only addition, used only in `apps/web/lib/push-sender.ts` (a typed stub lives in `lib/web-push.d.ts`). Pure payload, validation and delivery logic is in `lib/push.ts` with injected store and sender, so tests never reach a push service. Subscriptions are stored through `packages/portfolio/accounts.ts`. The service worker is the static file `apps/web/public/sw.js`. Environment: `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (the private key is server only, never in a public-prefixed variable). Generate a pair with `node scripts/vapid-keys.mjs`. Compatibility gate: re-check the endpoint allow-list when a browser vendor changes its push host.
