# Fathom · Technology stack and module ownership

Proposed baseline, uninstalled. Record exact tested versions at CP-00/01. PerpsHackSolana provides a workflow reference. Its Anchor program, Rust toolchain and SQLite receipt service solve a different problem.

| Layer or proposed path | Default | Responsibility and boundary |
|---|---|---|
| Workspace | Node.js 24 candidate, pnpm workspaces, strict TypeScript, ESLint | Pin exact compatible versions, one lockfile, reproducible scripts. |
| apps/web | Next.js App Router, React, Tailwind CSS | Routes, accessible controls, client-only charts and wallet approval. Server routes enforce sessions and policy. |
| packages/contracts | TypeScript and Zod | Versioned records, units, capability errors and wire validation. No server imports. |
| packages/analytics | Decimal arithmetic and pure TypeScript | Prices, returns, indicators, stress, funding and look-through. No SDKs, clocks, databases or UI dependencies. |
| packages/portfolio | Event normalization and ledger rules | Cash-flow classification, lot accounting, reconciliation and coverage. |
| packages/markets | Typed reader interfaces and provider adapters | CoinGecko, xStocks, Massive and FMP. Validate payloads at entry and expose normalized observations. |
| packages/solana | Wallet Standard, Solana Kit and typed RPC | Cluster, account data, Token-2022 scaling, message inspection and confirmation. Isolate SDK-specific transaction types. |
| packages/execution | Jupiter Swap V2, Phoenix Rise adapter, separate paper implementation | Quote, validate, approve, submit and reconcile. Paper cannot import live transport. |
| packages/storage | PostgreSQL, migrations and repository interfaces | Immutable event identities, snapshots, private settings, outbox. Temporary DB per integration run. |
| apps/worker | Node process, PostgreSQL jobs and optional Redis | Backfills, reports, alerts, rate limits and recovery. Cache never owns balances. |
| Charts | TradingView Lightweight Charts and Apache ECharts | Price series, overlays and research dashboards. Include attribution, units and equivalent tables. |
| Optional services | OpenAI structured outputs, Web Push | Evidence-based narration and opt-in notifications. Neither controls transactions. |
| Verification | Vitest, Playwright Chromium, Docker Compose for local services | Unit, provider contract, persistence, browser and opt-in external smoke suites. |

## Dependency direction and configuration

Apps compose domain services and inject adapters. Pure packages depend inward on contracts. Adapters may depend on contracts and vendor SDKs. Prevent browser imports of server configuration and privileged clients. Prefer a feature folder over creating a package for a single component. No separate microservice or custom Solana program is planned.

The root .env.local is the intended private source. At bootstrap explicitly test root loading for web and worker commands in the workspace. Tests inject dummy values. A blank value means unavailable. Never expose private values with NEXT_PUBLIC prefixes.

| Configuration names | Use |
|---|---|
| COINGECKO_API_KEY, COINGECKO_API_PLAN | Match plan and Demo/Pro host. Probe capability before advertising it. |
| HELIUS_API_KEY, SOLANA_RPC_URL, SOLANA_WS_URL | Derive endpoints from Helius or use explicit URL overrides. Verify the cluster and redact full URLs. |
| JUPITER_API_KEY | Server-side managed quotes and execution. Separate live enablement required. |
| MASSIVE_API_KEY, FMP_API_KEY | Optional licensed equity data and fund holdings. |
| OPENAI_API_KEY | Optional summaries. Deterministic explanations remain available. |
| DATABASE_URL, REDIS_URL | Local or hosted persistence and optional cache. No separate hosted provider keys needed for direct connections. |

Phoenix public reads and xStocks public metadata have no static key in this baseline. Phoenix user sessions use short-lived wallet authentication. Never store user signing material in configuration.

## Compatibility record to complete at bootstrap

Record host OS, Node, pnpm, Next and matching lint config, React and DOM, TS, wallet and transaction SDKs, database version, chart packages, Vitest and Playwright browser revision. Record selected pin, peer constraints, observed installation, browser result and review date. Use a single tested runtime across web and worker. Recheck strict install, build, signing serialization and relevant tests when pins change. Do not copy unverified reference pins.
