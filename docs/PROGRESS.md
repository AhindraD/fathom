## Current state · 16 December 2026

**Scope (D14).** Execution development targets Solana devnet only. Mainnet execution is out of scope. Jupiter quotes remain indicative. Wallet approval and a single devnet relay apply to the pinned Orca SOL to devUSDC swap (CP-12c) only.

**Verified through CP-11** within recorded scopes: host pins, workspace, contracts, market reader, discovery, tracker/reference, instrument comparison, wallet balances, ledger, portfolio, risk scenarios, paper replay. Dark depth-clarity UI ships across landing and app routes (production copy pass). Docker PostgreSQL 17 and Drizzle supersede the temporary ledger.

**Open execution gates (devnet).**

| CP | Status | Notes |
|---|---|---|
| 12 Spot review | VERIFIED | 12a–12d VERIFIED: indicative quote plus the devnet Orca swap in both directions. Live funded runs VERIFIED |
| 13 Approval and relay | VERIFIED | 13a–13c VERIFIED offline/e2e and live on devnet with a key file signer. Real browser wallet extension NOT RUN |
| 14 Settlement | VERIFIED | 14a–14d VERIFIED: reconcile, ledger and Portfolio display, live on devnet |
| 15 | IN_PROGRESS | 15a research verification VERIFIED. 15b execution waits for a devnet tracker market |
| 16–23 | NOT_STARTED | Deferred |

**CP-13c wired.** `/trade` rehearses SOL→sink, enables Wallet Standard approve after a successful simulation, and relays once via `POST /api/approve` (devnet + DB). **Next:** CP-14c fill reconciliation; live funded approve smoke when RPC/DB/wallet are available. Jupiter DEX on devnet still unavailable.

## Original planning baseline · 16 December 2026

Unborn Git branch. Existing untracked FATHOM_IMPLEMENTATION_PLAN.md preserved. Planning only. Added AGENTS.md, the seven living documents under docs, .gitignore and private blank .env.local. No dependencies installed, provider probes made, tests executed against an app or orders placed.

[Checkpoint details](LOI.md) · [Requirements](SPECS.md) · [User stories](USER_STORIES.md) · [Test gates](TESTING.md)

| CP | Scope | Status | Proof |
|---|---|---|---|
| 00 | Host and pins | VERIFIED | Host inventory + credential name check |
| 01 | Workspace bootstrap | VERIFIED | Install, unit, lint, typecheck, build, e2e |
| 02 | Identity and units | VERIFIED | 9 contract cases, 11 total unit and 8 browser passes |
| 03 | Market reader | VERIFIED | Offline replay and read-only SOL aggregate |
| 04 | Discovery and chart | VERIFIED | Live CoinGecko heatmap, table, history and onchain pools (CG-1, CG-2, CG-4). Mocked e2e plus live screenshot. |
| 05 | Tracker and reference | VERIFIED | Offline identity, split and session cases. Live NVDAx mint and FMP reference wired in CG-3 |
| 06 | Instrument comparison | VERIFIED | Live NVDAx vs NVDA close (CG-3), mocked e2e desktop and mobile. Regular-session path untested live |
| 07 | Wallet balances | VERIFIED | Read-only RPC and simulated Wallet Standard sessions |
| 08 | Ledger | VERIFIED | Local PostgreSQL replay and restart only |
| 09 | Portfolio | VERIFIED | Live priced wallet snapshot (CG-5). Return series removed until transaction history exists |
| 10 | Risk scenarios | VERIFIED | User or wallet supplied amounts, browser proof |
| 11 | Paper replay | VERIFIED | Real SOL closes over a fixed window, hermetic e2e (CG-6) |
| 12 | Spot review | VERIFIED | Orca SOL/devUSDC devnet swap, sell and buy (D18), live funded runs |
| 13 | Approval and relay | VERIFIED | Offline/e2e plus live key-file signer. Browser extension NOT RUN |
| 14 | Settlement | VERIFIED | 14a–14d, live reconcile and Portfolio ledger |
| 15 | Tracker execution | IN_PROGRESS | 15a VERIFIED (read-only mainnet verification of the NVDAx mint and both routes). Execution stays unavailable: no devnet market exists for a tracker |
| 16 | Perp research | VERIFIED | 16a market state, funding, depth and feed-gap handling. 16b read-only account health on Portfolio (mainnet, explicit lookup). Live shape checked against one real account, fixture values synthetic |
| 17 | Margin and exit rehearsal | IN_PROGRESS | 17a VERIFIED (paper perp simulation, margin rule checked against live venue accounts). 17b cancel, exit and withdrawal rehearsal NOT_STARTED, needs a venue environment |
| 18 | Live perps | NOT_STARTED | NOT RUN |
| 19 | Fund overlap | NOT_STARTED | NOT RUN |
| 20 | Basket execution | NOT_STARTED | NOT RUN |
| 21 | Alerts | IN_PROGRESS | 21a VERIFIED (browser-local). 21b VERIFIED (wallet-signed session, server-side rules and inbox, background worker), proven with a stand-in wallet only, real extension signMessage NOT RUN. 21c optional browser push IMPLEMENTED and proven with a stand-in PushManager, a real push to a real browser NOT RUN (needs the owner's `VAPID_SUBJECT` and browser), so 21c stays open |
| 22 | Reports and assistant | VERIFIED | 22a VERIFIED (deterministic, versioned, evidence-bound reports kept in the browser). 22b VERIFIED (optional Gemini summary shown only if it passes the evidence check; live Gemini runs PASS. Safety rests on the output check, proven with adversarial outputs in unit cases, not on the model obeying the prompt) |
| 23 | Release rehearsal | VERIFIED | Agent-runnable gates VERIFIED: clean-clone rehearsal 10 of 10, accessibility scan, secret and bundle scan, restore check, 23-case outage and exposure drill, demo reproduction ([RELEASE](RELEASE.md), D29). Owner-run proofs stay NOT RUN: real wallet extension, real push, HTTPS and multi-instance on a deployed host, screen reader pass |

**Blockers and owner actions** are kept in [BLOCKERS](BLOCKERS.md).

### Next work in dependency order

1. Approve once with a real browser wallet extension on devnet (the Wallet Standard path is proven only with a fixture wallet and a key file signer).
2. CP-15b stays blocked until a devnet tracker market exists. CP-17b and CP-18 (cancel, exit and withdrawal rehearsal, live perps) need the owner's decision on Phoenix eligibility and an environment first. CP-19 fund overlap needs a data source decision. CP-21c (push) would add one provider (VAPID keys, service worker) and needs its own decision.

## 16 December 2026 · CP-01 workspace and landing

Status: VERIFIED. Baseline: working tree on `main` with pnpm lockfile.

- FT / US: 01, 17 / 01, 13
- Intended: pnpm workspace, `@fathom/web` shell, depth-clarity marketing landing with DepthField WebGL, continuity scroll, NVIDIA honesty fixtures, Explore/Paper/Live modes, capability doors
- Negative: reduced-motion still frame; honesty premium hidden without reference; no wallet on Explore paths; no live quote claims
- Changed: `apps/web/**`, root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.env.example`, scripts, living docs
- Commands (exit 0): `pnpm install --strict-peer-dependencies`; `pnpm test:unit` (2 passed); `pnpm typecheck`; `pnpm lint`; `pnpm build`; `pnpm test:e2e` (8 passed, chromium + mobile)
- Browser: brand-first hero “Fathom”; fixture honesty; keyboard focus; reduced-motion DepthField canvas present
- Next: CP-02 identity contracts; CP-04 swaps landing fixtures to live research

## 16 December 2026 · CP-00 host and pins

Status: VERIFIED. Baseline: working tree on `main`.

- FT / US: 01 / 01
- Intended: inventory host, ignore rules, credential names only, pin Node/pnpm and offline scope
- Negative: do not print secret values; do not track `.env.local`
- Changed: `docs/TECH_STACK.md` compatibility record, `scripts/cp00-inventory.sh`, this ledger
- Commands: `bash scripts/cp00-inventory.sh` → exit 0. Node v24.23.0, pnpm 12.26.0. All eleven config names blank. `.env.local` ignored and untracked.
- Missing services: every provider and database key blank → offline fixtures only for CP-01
- Next: CP-01 workspace and marketing landing

## 16 December 2026 · Design system docs (pre-CP-00)

Status: VERIFIED for documentation only. Working tree unborn; no packages installed yet.

- FT / US: 01, 17 / 01, 13
- Decisions: D08 depth clarity design system and CP-01 marketing landing; D09 fixture-only landing claims
- Changed: `docs/DECISIONS.md`, `docs/TECH_STACK.md`, `docs/LOI.md` (CP-01), `docs/TESTING.md`, `docs/SPECS.md` (FT-17), this ledger
- Proof: documentation pass only. No install, build or browser smoke.
- Next: CP-00 host and pin inventory, then CP-01 shell and landing.

## Entry format

Append one entry per slice and turn. Update the summary row without overwriting previous evidence.

- Date, checkpoint and child ID, status, baseline revision or working tree
- FT and US IDs, intended result and negative case
- Changed files and decisions
- Exact commands, exit codes, passed/failed/skipped counts
- Browser, fixture, provider or transaction evidence and redacted artifact paths
- Missing proofs, reason, affected requirements and next action

## 16 December 2026 · CP-02 identity and units

VERIFIED · FT-02 / US-02 identity portion · main 7e58e7f. CP-00 inventory and CP-01 landing were present. No prior contracts package. Added packages/contracts, updated root scripts and lockfile, web lint exclusions, SPECS, TECH_STACK, TESTING and this ledger.

- PASS (exit 0) bash scripts/cp00-inventory.sh and pnpm install --offline --frozen-lockfile --strict-peer-dependencies. Local env ignored and untracked. Initial pnpm test:unit passed 2 web tests.
- Setup retry: pnpm add rejected --fetch-retries. pnpm add --save-exact zod@4 and pnpm add -D -E eslint@9.39.5 typescript-eslint@8 succeeded in packages/contracts.
- PASS (exit 0) pnpm --filter @fathom/contracts test:unit, 9/9. Synthetic identities, collisions, interval changes, unsupported versions, exact unit conversions, missing and stale observations. No real mints or network calls.
- Initial pnpm lint failed (1) scanning generated Next output. Excluded generated files. pnpm lint, pnpm typecheck and pnpm test:unit then passed. In-place pnpm build failed (1) missing _not-found/page.js.nft.json. Port 3000 occupied. First isolation command lost shell variable quoting and /tmp offline install could not access cached packages. Used a clean WSL home directory copy of Git-visible files, excluding secrets, with port 3117 in the copy only.
- PASS in clean copy (each exit 0) pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm build, pnpm lint, pnpm typecheck, pnpm test:unit (11/11), CI=1 pnpm test:e2e (8/8 desktop and mobile). No failures or skips in final suites. Browser tests cover the existing landing. The NVIDIA comparison UI remains CP-06.
- Provider and storage integration NOT APPLICABLE to pure contracts. Next CP-03a, deterministic market normalization and rate-limit fixtures. Live access remains unverified.

### CP-02 in-place recheck · 16 December 2026

PASS at 144d056. ss -ltn filtered to port 3000 showed no listener. pnpm build and CI=1 pnpm test:e2e exited 0 in the original WSL checkout on port 3000, 8/8 passed. This resolves the build verification gap.

## 16 December 2026 · CP-03a SOL market reader

VERIFIED offline · baseline e87f4a9 · FT-03 / US-01 data layer. Added packages/markets, lockfile, specs and testing notes. Synthetic fixtures cover credential absence, Demo/Pro routing, concurrent reads, cooldown and recovery, gaps, time ordering, stale fallback and redacted transport errors.

PASS (exit 0 each) pnpm install --offline --strict-peer-dependencies, pnpm --filter @fathom/markets test:unit (6/6), pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (17/17), pnpm build, CI=1 pnpm test:e2e (8/8 on port 3000). Existing landing browser suite only. No UI change.

NOT RUN live provider probe. CoinGecko key and plan blank. Parent CP-03 remains open for CP-03b configuration and provider evidence. Keep landing fixtures labeled.

## 16 December 2026 · CP-03b · VERIFIED

FT-03 / US-01 reader, baseline 6e66ee9. packages/markets configuration, tests, scripts/probe-sol.mjs. Initial node --env-file=.env.local scripts/probe-sol.mjs returned 2 twice before network access due to plan label formatting. Accept a single recognized tier in a descriptive label, reject ambiguity and missing configuration. After offline replay the same read-only command passed (0), SOL/USD age 15094 ms. No credentials recorded.

PASS exit 0 each. pnpm --filter @fathom/markets test:unit (7/7), pnpm lint, pnpm typecheck, pnpm test:unit (18/18), pnpm build, CI=1 pnpm test:e2e (8/8). Next CP-04. No history or execution entitlement inferred.

## 16 December 2026 · CP-04 · VERIFIED for preview scope D10

FT-04 / US-01, baseline f94fc96. Replaced Discover placeholder, added synthetic history and tests, Next configuration, market workspace dependency, lockfile, API route and evidence drawer. Verified sample range and gaps independently of the SOL provider quote.

- PASS 0 pnpm --filter @fathom/web test:unit (4/4), pnpm install --offline --frozen-lockfile --strict-peer-dependencies. First CI=1 pnpm test:e2e exited 1 (10 passed, 2 failed). Development browser identified a hydration mismatch in an SVG title. Combined its children into one text value.
- PASS 0 each after fix: pnpm lint, pnpm typecheck, pnpm test:unit (20/20), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/discover.spec.ts (4/4), CI=1 pnpm test:e2e (12/12 desktop and mobile). Tested missing references, partial data, search, keyboard focus, stale quotes, console and horizontal overflow.
- Separate live smoke PASS 0 using apps/web node_modules/.bin/next start -H 127.0.0.1 -p 3119 and Chromium Check SOL/USD. Snapshot appeared. No live historical series, volume, trades or licensed reference claims. Next CP-05.

## 16 December 2026 · CP-05 · VERIFIED offline

FT-05 / US-02 baseline 531293a. packages/markets reference helper and fixture tests. PASS 0 pnpm --filter @fathom/markets exec vitest run reference.test.ts (4/4), pnpm lint, pnpm typecheck, pnpm test:unit (24/24), pnpm build, CI=1 pnpm test:e2e (12/12). Friday close, weekend age, Monday split, missing reference and wrong mint covered. Live issuer and licensed session validation NOT RUN. CP-06 will expose the fixture comparison.

## 16 December 2026 · CP-06 · VERIFIED fixture preview

FT-04, FT-05 / US-02 baseline 8152491. Discover links to the Research page. Added synthetic NVIDIA session records, contract dependency and browser coverage. PASS 0 each: pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (24/24), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/research.spec.ts (2/2), CI=1 pnpm test:e2e (14/14). Desktop and mobile tested stale close, aligned session, missing reference, sample count, keyboard, console and disabled trading. No licensed share price or execution claim. Next CP-07 wallet reads.

## 16 December 2026 · CP-07 · VERIFIED read-only scope

FT-06 / US-03, baseline ee106c0. Added packages/solana, wallet panel, API and browser fixtures, web dependencies and lockfile. PASS exit 0 each: pnpm --filter @fathom/solana test:unit (3/3), pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (27/27), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/wallet.spec.ts (2/2), CI=1 pnpm test:e2e (16/16). Wallet Standard simulated only. No signing.

Read-only genesis check detected devnet override and verified full mainnet hash independently. Live smoke on port 3119 per TESTING returned 200 with matching owner and empty balances on both networks, 400 on invalid network. Funded token accounts covered by synthetic tests only. Next CP-08.

## 16 December 2026 · CP-08 · VERIFIED offline

FT-07 / US-04 baseline 4d00baa. Added packages/portfolio, lockfile, testing notes and D11. PASS 0 each: pnpm --filter @fathom/portfolio test:unit (2/2 including storage integration), pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (29/29), pnpm build, CI=1 pnpm test:e2e (16/16). Duplicate replay, conflict rollback, cursor resume, external flows, unknown lots and mismatch verified locally. No live archive ingestion or hosted database claim. Next CP-09.

## 16 December 2026 · CP-09 · VERIFIED synthetic portfolio

FT-08 / US-04 baseline e35246a. Portfolio package performance and tests, web sample model and preview, header, Discover query context, e2e and workspace dependencies. PASS 0 pnpm --filter @fathom/web test:unit (5/5), pnpm --filter @fathom/portfolio exec vitest run performance.test.ts (2/2), pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (32/32), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/portfolio.spec.ts (2/2). CI=1 pnpm test:e2e initially failed 2/18 on ambiguous 2 SOL sample and wallet text. After exact wallet matching, CI=1 pnpm --filter @fathom/web exec playwright test e2e/wallet.spec.ts (2/2), lint, typecheck and full browser suite (18/18) passed exit 0. Historical P&L applies to fixtures only. Next CP-10.

## 16 December 2026 · CP-10 · VERIFIED fixture scope

FT-09 US-05 baseline 70273c4. Shared portfolio stress calculations, Portfolio and Simulator with no-change case, buy fee, shock and adjustable limit. Reject missing data and orders larger than cash. No trade submitted.
PASS exit 0 each: pnpm --filter @fathom/portfolio exec vitest run performance.test.ts, pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (33/33), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/risk.spec.ts (2/2), CI=1 pnpm test:e2e (20/20). Next CP-11.

## 16 December 2026 · CP-11 · VERIFIED fixture scope

FT-10 US-06 baseline be0ae73. Portfolio replay engine, Simulator paper account, specs and tests. Initial shell invocation failed to parse before writing, corrected quoting and reran. Verified virtual fills, fees, adverse move, no API traffic, rejection and reload. No real trades.
PASS exit 0 each: pnpm --filter @fathom/portfolio exec vitest run replay.test.ts, pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (35/35), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/paper.spec.ts (2/2), CI=1 pnpm test:e2e (22/22). Next CP-12.

## 16 December 2026 · DB-01 VERIFIED
FT-07/10 US-04/06. Replace temporary PGlite and browser history with Docker PostgreSQL and Drizzle. Test migrations, restart, conflicting pages, session isolation and legacy key removal.

Baseline d06b616. Compose, Drizzle schema and migration, portfolio storage and ledger modules, API, simulator and browser integration, environment bootstrap, lockfile and docs updated. PGlite only held disposable tests. Real browser-local history migration runs on next Simulator visit at each origin. No access to existing user browser profiles.

PASS 0 pnpm db:generate, pnpm db:up twice, pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (34/34), pnpm test:integration (2/2), pnpm build. CI=1 pnpm --filter @fathom/web exec playwright test e2e/paper.spec.ts initially failed two ambiguous alert locators, scoped to paper section and passed 6/6. CI=1 pnpm test:e2e passed 26/26. Docker restart and persistence comparison per TESTING passed, application table had zero test rows. Jupiter read-only SOL price smoke returned HTTP 200 and numeric price. No orders sent. Next CP-12 unsigned spot previews.

## 16 December 2026 · AI configuration · VERIFIED

Baseline 38d042c, FT-16 / US-12. Updated the env template, private placeholder, inventory, local plan, stack and D13 to use Google Gemini. PASS 0 bash -n scripts/cp00-inventory.sh, bash scripts/cp00-inventory.sh, Node parseEnv name checks on both files, git check-ignore -v .env.local and git ls-files .env.local (untracked). No application logic changed. Model calls NOT RUN, key blank and assistant scheduled for CP-22. Next CP-12.

## 16 December 2026 · Provider verification

Baseline 47c1313. FT-03 / US-01. Fixed Node ERR_MODULE_NOT_FOUND on the reference export with an explicit TypeScript extension. Initial TS5097 resolved by enabling extension imports for both no-emit consumers. PASS exit 0 node --env-file=.env.local scripts/probe-sol.mjs (SOL/USD), pnpm --filter @fathom/markets test:unit (11), pnpm typecheck, pnpm lint, pnpm test:unit (34), pnpm test:integration (2), pnpm build and CI=1 pnpm test:e2e (26). Read-only checks passed for Helius mainnet, devnet RPC, Jupiter SOL price, Gemini model list and token count, Massive NVDA previous close, FMP NVDA profile and PostgreSQL. Massive NVDA snapshot 403 and FMP SPY holdings 402. Keep unavailable data labeled. No trading or generation checks. Next CP-12.

## 16 December 2026 · CP-12a VERIFIED review preview

FT-11 US-07 baseline 4a64c16. packages/execution, quote API, Trade and Discover, dependencies, browser tests. PASS 0 pnpm --filter @fathom/execution test:unit (2/2), pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm lint, pnpm typecheck, pnpm test:unit (36/36), pnpm test:integration (2/2), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/quote.spec.ts (2/2), CI=1 pnpm test:e2e (28/28). Read-only mainnet SOL/USDC quotes HTTP 200 both ways. Devnet wallet 3 SOL. Unsigned memo simulation passed. No signing or movement. CP-12 remains open for wallet-specific Jupiter instructions, lookup tables, effects, fees and portfolio delta verification. Only independent fixture work can proceed into later gates.

## 16 December 2026 · CP-13a VERIFIED controlled relay

FT-12 US-07 baseline 15aa005. Drizzle order attempt schema, migration, private store and fixture tests. Single atomic claim on intent and signature, expiry, rejection, concurrency, unknown outcome and reconnect by original signature. PASS 0 pnpm db:generate, pnpm test:integration (4/4), pnpm db:migrate, pnpm lint, pnpm typecheck, pnpm test:unit (36/36), pnpm build, CI=1 pnpm test:e2e (28/28). No signing, live relay or approval UI wired. Requires independently verified signatures and reviewed instructions before exposure. Next CP-14a controlled reconciliation.

## 16 December 2026 · CP-14a VERIFIED synthetic receipt accounting

FT-12 US-08 baseline da99ec7. packages/portfolio settlement and tests. PASS 0 pnpm --filter @fathom/portfolio exec vitest run settlement.test.ts (4/4), pnpm test:integration (5/5), pnpm lint, pnpm typecheck, pnpm test:unit (40/40), pnpm build, CI=1 pnpm test:e2e (28/28). Simple fee-payer SOL/USDC only. Fixture event replay deduplicated. No live receipt ingestion or transaction broadcast. Real-money gates CP-12 to CP-14 remain open.

## 16 December 2026 · CP-12b IN_PROGRESS
FT-11 US-07 baseline d0f451f. Inspect unsigned Jupiter messages, check chain, lookups, costs, effects, and simulate without signing. Reject unsupported routes. Exercise offline cases separately.

## 16 December 2026 · CP-12b VERIFIED read-only inspection scope

FT-11 US-07 baseline d0f451f. Added execution inspect module, trade inspector, server API and tests. First typecheck failed on branded Kit bytes. Corrected the message encoding type and hash input. Initial remote attempts had RPC errors. Repeat live Jupiter build probes with disposable unfunded addresses resolved one RPC lookup table each and obtained SOL sell and buy fee estimates. Both simulations returned errors and were blocked. No private key, signing or relay. Successful funded wallet effects remain unverified. PASS exit 0 pnpm --filter @fathom/execution test:unit (4/4), pnpm lint, pnpm typecheck, pnpm test:unit (42/42), pnpm test:integration (5/5), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/quote.spec.ts (4/4), CI=1 pnpm test:e2e (30/30). Next CP-13b independent controlled signature verification.

## 16 December 2026 · CP-13b VERIFIED offline signature checks

FT-12 US-07 baseline 9b10fc6. packages/execution approval guard and tests. PASS 0 pnpm --filter @fathom/execution exec vitest run approval.test.ts (3/3), pnpm lint, pnpm typecheck, pnpm test:unit (45/45), pnpm test:integration (5/5), pnpm build, CI=1 pnpm test:e2e (30/30). Synthetic blockhash and disposable in-memory keys. Reject modified messages, extra bytes, invalid signatures, changed sessions and replay. No approval endpoint, real wallet signing or live submission. Next CP-14b finalized activity read.

## 16 December 2026 · CP-14b VERIFIED latest native activity

FT-12 US-08 baseline 2977f60. Solana reader and tests, balances API, Portfolio and wallet browser tests. PASS 0 pnpm --filter @fathom/solana test:unit (5/5), pnpm lint, pnpm typecheck, pnpm test:unit (47/47), pnpm test:integration (5/5), pnpm build, CI=1 pnpm --filter @fathom/web exec playwright test e2e/wallet.spec.ts (4/4), CI=1 pnpm test:e2e (32/32). Chromium against production build on loopback 3119 read the existing finalized devnet deposit at slot 533466392, native 0 to 3 SOL, 11360 lamports paid by another account. No new transaction. Receipt covers native deltas only. Wallet-specific successful mainnet simulation, signing and actual swap reconciliation remain unverified.

### 16 December 2026 · CP-12b/13b devnet boundary · VERIFIED
Baseline 23e68f6. FT-11/12, US-07/08. Approval and attempt storage compare networks but accept matching mainnet inputs. Exercise rejection before persistence or relay, preserve offline rehearsal, run unit, Docker, build and browser gates and refresh unsigned devnet proof.

## 16 December 2026 · Production UI pass · VERIFIED (local)

Working tree dark depth-clarity restyle across routes. Removed user-facing Research preview / Sample / Synthetic / fixture demo copy from landing, footer, discover, research, portfolio, simulator and trade. DepthField crowns raised (amps ~0.82/0.70, loft floor higher) with wider smooth slopes; hero mask eased so crowns stay visible. Chart and form surfaces use field/surface tokens instead of white. E2e assertions updated for footer, portfolio region name and paired observations.

- PASS `pnpm --filter @fathom/web typecheck`
- PASS chromium `landing` + `portfolio` + `research` e2e (6/6) against local dev on :3000
- Browser smoke: `/`, `/discover`, `/portfolio`, `/trade` on dark tokens; no Research preview in footer

### CP-12b/13b devnet boundary proof (moved)

FAIL then PASS — matching-network regression failed before the guard. PASS after — approval 4/4, integration 5/5. Isolated copy at 23e68f6 on port 3117: unit 48/48, build, CI e2e 32/32. PASS read-only devnet balance 3 SOL and unsigned memo via probe-review.mjs. Devnet swap, wallet approval, relay and fill reconciliation NOT RUN. Mainnet execution NOT APPLICABLE under D14.

## 16 December 2026 · Devnet alignment + progress verification · VERIFIED

Owner: keep execution on devnet; do not pursue mainnet execution.

- Code: portfolio network default devnet; inspect API accepts only network=devnet and uses SOLANA_RPC_URL; inspect genesis check uses devnet hash; trade copy and e2e labels updated
- Docs: README, AGENTS, LOI, TECH_STACK, SPECS FT-11, TESTING, this ledger
- PASS pnpm typecheck (all packages)
- PASS pnpm test:unit (contracts 9, markets 11, execution 8, solana 5, portfolio 10, web 5)
- PASS pnpm test:integration (5/5)
- PASS chromium e2e landing+portfolio+research+quote+wallet (10/10) against local dev on :3000
- Next: CP-12c supported devnet swap pair; no mainnet execution work

## 16 December 2026 · Demo showcase cut · VERIFIED (local)

Polish for recordable demo without wallet signing. Header and capability doors include Trade. `/trade` shows indicative Jupiter quote, illustrated portfolio impact, and unsigned devnet memo rehearsal via `POST /api/rehearse` (`@fathom/execution/rehearse`). Signing stays disabled. CP-12c DEX swap and CP-13c/14c remain open.

- PASS pnpm --filter @fathom/execution test:unit (includes rehearse binding)
- PASS pnpm typecheck
- PASS chromium e2e landing + quote/rehearsal
- Next: record demo; CP-12c when a supported devnet swap route exists

## 16 December 2026 · CP-12c VERIFIED devnet SOL→sink effect route

FT-11 / US-07. Jupiter has no reliable devnet swap liquidity, so CP-12c pins an interim effect route: memo-bound review terms plus SystemProgram transfer of spend lamports to sink 9GUKEPAcvhCYA5wYG5xcAqxeRCsteXVBdyHAc8yowv25 (fathom-devnet-sol-sink-v1). Simulation checks wallet and sink lamport deltas and fee cap. USDC buy path remains memo-only. Signing stays disabled.

- Changed: packages/execution/spot-route.ts, rehearse.ts, probe-review.mjs, trade rehearsal UI, e2e quote
- PASS pnpm --filter @fathom/execution test:unit (11/11) and typecheck; pnpm --filter @fathom/web typecheck
- PASS chromium e2e landing + quote/rehearsal (6/6)
- Live probe NOT RUN in this turn (SOLANA_RPC_URL not available to the shell). Run `node --env-file=.env.local packages/execution/probe-review.mjs <funded-devnet-address>` before claiming funded simulation.
- Next: CP-13c requires your OK to enable wallet approval and a single devnet relay.

## 16 December 2026 · CP-13c VERIFIED wallet approve + single devnet relay (offline/e2e)

FT-11 / US-07 / FT-12. After owner OK, SOL spot rehearsal returns unsigned wire bytes with `signingEnabled` true. Trade UI connects a matching Wallet Standard account on `solana:devnet`, signs with `solana:signTransaction` (exact bytes), and POSTs `/api/approve`. Server runs `verifyApproval`, claims one `order_attempt_v1` row via `attemptStore`, relays once on devnet, and supports recover-by-signature. Memo USDC path stays unsigned.

- Changed: packages/execution/rehearse.ts, devnet.ts; apps/web/app/api/approve; trade rehearsal UI; e2e quote approve intercept; TESTING, DECISIONS D15, this ledger
- PASS pnpm --filter @fathom/execution test:unit (11/11), typecheck; pnpm --filter @fathom/web typecheck; pnpm lint; pnpm test:unit; pnpm --filter @fathom/web build
- PASS CI=1 chromium e2e e2e/quote.spec.ts (3/3) including approve+relay intercept
- Live funded approve smoke NOT RUN (needs funded wallet + RPC + DB in this shell)
- Next: CP-14c fill reconciliation; live approve when authorized credentials are available

## 16 December 2026 · CP-14c-a VERIFIED SOL→sink reconciler (pure)

FT-12 / US-08. Baseline 04b0f83. `sinkReceipt` in packages/portfolio/settlement.ts reconciles fathom-devnet-sol-sink-v1. The route is not a swap, so spend is recorded as one `withdrawal` (SOL) plus one `fee`. It requires matching network (devnet only), wallet, signature and sink; wallet delta (net of fee) must equal -spend and sink delta +spend; fee within cap; refreshed balance must equal post balance. Pending returns null; failed keeps only the fee and rejects any movement. Replay through the devnet ledger with identical events is a no-op.

- Changed: packages/portfolio/settlement.ts, settlement.test.ts, ledger.integration.test.ts, package.json (`./settlement` export)
- PASS settlement.test.ts (7/7: reconcile, replay equality, pending, 8 mismatch/unrelated cases, failed fee-only)
- PASS pnpm test:integration (6/6, includes replay not duplicating fill), pnpm lint, pnpm typecheck, pnpm test:unit
- NOT RUN build and e2e (no UI or route change). Live evidence NOT RUN: reader and API are 14c-b
- Parent CP-14c stays IN_PROGRESS
- Superseded by the next entry. Correction: `ledger.sync` is a paged importer and stops once a null cursor is stored, so this entry's replay test proved less than claimed. The next entry adds `append` and a real idempotency test.

## 16 December 2026 · CP-14c-b/c VERIFIED reconcile reader, route and Trade check (offline/e2e)

FT-12 / US-08. Baseline 04b0f83 plus the previous entry. Added `readSinkEvidence` and pure `sinkEvidence` (packages/solana), an idempotent `account.append` on the devnet ledger and `attempts.find` (term-bound lookup), `reconcileAttempt` (apps/web/lib/reconcile.ts, injected deps), `POST /api/reconcile` (devnet, DB and RPC required, 2s throttle) and a "Check fill on-chain" action on Trade after a submitted attempt. Spend is client-supplied but only accepted when finalized wallet and sink balance changes reproduce it exactly. The attempt must match wallet, message hash and expiry. A finalized result appends one withdrawal and one fee and marks the attempt finalized. A failed one keeps only the fee. Pending writes nothing.

- Developer tooling: project-level `.cursor/mcp.json` (CoinGecko keyless MCP and Docs MCP) and `.cursor/skills/coingecko` (from github.com/coingecko/skills). Dev tools only, no product runtime dependency, no key stored. See D16.
- PASS solana unit (7/7, includes sinkEvidence), settlement (7/7), web reconcile unit (4/4), integration (6/6: append idempotent, conflicting event rejected, later append after complete import)
- PASS pnpm lint, typecheck, test:unit, test:integration, `pnpm --filter @fathom/web build` (lists /api/reconcile)
- PASS CI=1 chromium + mobile e2e 34/34 including reconcile pending then reconciled. Fixed stale discover.spec copy ("No observations to plot") left by the production UI commit
- NOT RUN live reconciliation against devnet (needs a funded submitted attempt, SOLANA_RPC_URL, DATABASE_URL). Reader tests use synthetic transaction evidence. The route validation paths are covered only through the injected orchestration and the e2e intercept
- Parent CP-14c: all offline children VERIFIED. Parent closes with the live funded smoke (approve, then check fill)
- Next: live funded CP-13c/14c smoke. Agree wallet, size, total fee cap and recovery plan first (AGENTS.md). Then Portfolio page display of devnet ledger events (CP-14d) and CP-12c DEX upgrade

## 16 December 2026 · CP-13c/CP-14c VERIFIED live on devnet · Docker packaging

FT-11 / FT-12 / US-07 / US-08. Owner supplied a funded devnet keypair file (kept outside the repo, never printed) and authorized its use. Terms: wallet 3LESzooUojjdCmGMyAdo2uWLDCHvgiLSsZoyU3Dm4L6H, spend 0.01 SOL (script ceiling 0.05), fee cap 1,000,000 lamports (code-enforced), pinned sink only, one relay, recover by signature. `packages/execution/devnet-smoke.mjs` signs the exact rehearsed bytes locally and drives the same `/api/rehearse`, `/api/approve`, `/api/reconcile` routes a browser wallet would use. A mocked or file-key signer proves the server path, not the Wallet Standard browser path, which stays covered by the e2e fixture.

- PASS live devnet: rehearse simulated, approve 200 submitted once, finalized signature 2Q4Z4Mp9iqDNA7vHmGy2XFn51eFJ17WiFEUDLFdLCoMnXBo6y3Ptu1df8CNMhk4JzhEQBZEiPwCs3UHUMeRCw4As, reconcile reconciled.
- PASS decoded effects: wallet delta -10005000 (spend 10000000 + fee 5000), sink +10000000. Actual reconciliation separately: attempt row `finalized`; devnet ledger has exactly one `withdrawal -10000000` and one `fee -5000` for that signature.
- NOT RUN live replay of an identical reconcile against the database (covered by integration `append` idempotency test). NOT RUN browser wallet signing against a real extension.
- Docker: added `Dockerfile`, `.dockerignore`, compose `migrate` and `app` services (profile `app`), `scripts/docker-setup.sh` and `.github/workflows/docker.yml` (GHCR publish on main). PASS local `bash scripts/docker-setup.sh --build`: image built, migrate exited 0, app healthy, `/`, `/discover`, `/trade`, `/portfolio`, `/api/sol` 200, container runs as non-root, image contains only `.env.example`. NOT RUN pulling `ghcr.io/ahindrad/fathom` (not yet published; needs push to main). 
- Next: CP-14d show devnet ledger events on Portfolio, then CP-12c DEX upgrade. Optional: push to publish the image

## 16 December 2026 · Repository hygiene audit

Owner asked for granular commits and a check for files that must not be tracked. PASS: `AGENTS.md`, `FATHOM_IMPLEMENTATION_PLAN.md`, `.env.local` and `docs/demos/GROK_DEMO_VIDEO_BRIEF.md` are ignored and were never in history (checked by path). PASS: no tracked file contains a Solana keypair array, PEM private key block, provider key in a URL, or an assigned provider key or database password value (file-name-only scan; the single `scripts/db-init.mjs` hit builds the value at runtime). Added ignore rules for keypair and wallet files, `.pem`/`.key`, `.solana/`, local tool overrides, logs and demo video files. The 34 MB `fathom-demo.mp4` stays untracked: host it externally. NOT RUN: a full-history content scan (blocked by the review gate as credential handling). Run `git log --all -p -G"<pattern>"` yourself if you want that proof before publishing.
- Commits: one per behavior, listed in `git log` since 04b0f83.

## 16 December 2026 · Docker simplified to local build

Owner pointed out anyone can build the image from the repo, so the GHCR publish workflow was dropped. `.github/` removed, `scripts/docker-setup.sh` always builds from the `Dockerfile` (`--down` stops), compose uses the local tag `fathom-web:local`, README and package scripts updated. Supersedes the pull and GHCR notes in the Docker entry above.

## 16 December 2026 · CG-1 to CG-6 VERIFIED live CoinGecko data across the product (D17)

Owner asked to implement every CoinGecko plan one by one, drop all fixtures and put the heatmap in the UI. Baseline cc1fb68 for CG-1/2, then one commit per slice (7710496, 0b023d4, 94e0f31, 10d39b3, a82f96c, dd74d3a). FT-04, FT-05, FT-08, FT-10. US IDs unchanged.

- **CG-1/2 Discover.** Live heatmap (squarified, area by market cap, tint by 7D or 14D return), ranked table, history and evidence drawer from `/coins/markets` and `/coins/{id}/market_chart`. Stablecoins hidden with a count. Gaps are not filled.
- **CG-3 NVIDIA.** `packages/markets/nvidia.ts` pairs CoinGecko `nvidia-xstock` (Solana mint from `platforms.solana`) with an FMP NVDA quote, reusing `compareTracker`. Research and the landing section show real marks. Live result at 02:25 UTC on a closed market: NVDAx 118.44 against the 119.22 close = -0.65%. No perp source exists, so the card says so. Regular-session comparison needs a share quote under a minute old, so it is often withheld live. Exchange holidays are not modeled.
- **CG-4 Onchain.** `trendingPools` (GeckoTerminal via CoinGecko) feeds a "Trending on Solana" table. Every row shows liquidity, volume and age, and flags Low liquidity (under $100k), New pool (under 7 days) and Liquidity unknown. Tokens are unvetted and the copy says so.
- **CG-5 Portfolio.** `valueHoldings` marks a mainnet wallet snapshot to market (`/simple/token_price/solana`, bounded batches, prices over an hour old excluded, unpriced tokens collapsed and left out of the total). Devnet reports no market value. The illustrated account, its return chart and the sample ledger are gone, so there is no return series until a transaction history exists. The stress test starts from the wallet's priced SOL and stablecoin cash or from user-entered amounts. Trade "Portfolio impact" now hands the quoted notional to it. Live check on a public mainnet wallet: SOL 4.27 priced $235.16, total $347.48, 588 unpriced tokens listed separately.
- **CG-6 Paper and cleanup.** Paper trading replays real SOL daily closes over the fixed window 1 to 15 Dec 2026 via `/market_chart/range`, fetched server side for both the client and the save validation. Prices unavailable pauses the account. `apps/web/lib/fixtures` is deleted. Landing copy moved to `lib/landing-content.ts` and the invented NVDAx 102.40 and perp 101.85 marks and decorative price curves were removed. E2e is now hermetic: `scripts/test-server.mjs` runs the app against a loopback CoinGecko stub (accepted only for 127.0.0.1) and the real key never reaches the test server.
- PASS pnpm lint, typecheck, test:unit (markets 31, portfolio incl. valuation 5, web 23 and the other packages), test:integration (6/6), pnpm build (new routes listed), CI=1 pnpm test:e2e 54/54 chromium and mobile on the production build.
- PASS live: `/api/research/nvidia`, `/api/onchain/trending`, `/api/markets`, `/api/balances` mainnet valuation, with browser screenshots of Discover (heatmap and trending) and Research.
- NOT RUN live paper trading against the real provider in a browser (e2e uses the stub; the range endpoint was probed live and returned 16 daily points from 1 Dec). NOT RUN a regular-session NVIDIA comparison (market closed during testing). NOT RUN a mainnet wallet with a stablecoin balance through the browser (covered by the mocked valuation response and unit tests).
- Known limits: paper accounts saved earlier on the synthetic path replay against real prices and may fail validation (dev database only, reset by clearing the cookie). Wallet pricing looks up at most 300 funded mints, the rest show as unpriced. The paper window is fixed and must be moved by a decision once the practice period should advance.
- Next: CP-14d show the devnet ledger on Portfolio, then CP-12c DEX upgrade. Optional: a licensed share feed, a perp venue and a transaction-history return series.

## 16 December 2026 · CP-13d VERIFIED wallet sign-in on Trade (devnet)

FT-11 / US-07. Owner reported there was no way to sign in with a wallet to place the order. The wallet connect used to appear only inside the approval panel after pasting an address and rehearsing, so with no extension (for example the embedded preview browser) nothing visible offered a connection. Trade now has a Wallet section first: connect a Wallet Standard wallet that supports `solana:signTransaction` v0 on `solana:devnet`, the address fills in and locks to the connected account, and approval uses that same session. A rehearsal for another address is treated as stale and cannot be approved. Account switches or leaving devnet clear the session with a message. With no wallet detected the page says so and explains how to get one.
- Changed: apps/web/app/trade/wallet-bar.tsx (new hook and bar), rehearsal.tsx (session prop, inner connect removed), page.tsx, e2e/quote.spec.ts (approval test now connects first, plus no-wallet and switch/leave-devnet tests).
- Scope unchanged (D14): the order that can be signed is the devnet SOL to pinned sink spend. Jupiter swaps stay indicative and mainnet execution is out of scope.
- PASS quote.spec 10/10 (chromium and mobile), lint, typecheck. NOT RUN with a real browser wallet extension: the embedded browser has none, so the Wallet Standard path is proven only with the fixture wallet.

## 16 December 2026 · DOC-CG VERIFIED documentation for the CoinGecko implementation

Owner asked to update the docs, agent guide and README and to explain well how CoinGecko is used. Baseline d8e09e7. FT-03, FT-04, FT-05, FT-08, FT-10. No code changed.

- README: new "How Fathom uses CoinGecko" section (feature, endpoint, what it drives and the degraded behavior; client behavior; honesty rules; the NVDA share gap and FMP; tooling; verification), a "Powered by CoinGecko" line, rewritten flow steps, the `FMP_API_KEY` and plan setup text, scope and known limits, a repaired repo-map table, and fresh PNG screenshots of the Discover heatmap, Research and onchain trending (old webp of Discover and Research removed).
- AGENTS.md (git-ignored, edited locally): added a market-data and CoinGecko rules section.
- SPECS: CoinGecko data contract per surface. TECH_STACK: configured-services row and a CoinGecko integration note (plan and host, client, endpoints, limits, tooling, probe). TESTING: CoinGecko checks. LOI and USER_STORIES: fixture wording replaced by live-data acceptance. `.env.example`: key comments.
- PASS documented unit commands run as written (markets 20 tests across coingecko and nvidia, valuation 5). NOT RUN a fresh live probe, since no endpoint behavior changed.
- Known gap: the Trade screenshot is still from an earlier build.
- Next: CP-14d show the devnet ledger on Portfolio, then CP-12c DEX upgrade.

## 16 December 2026 · CP-14d VERIFIED devnet ledger on Portfolio

FT-12 / US-08. Commit 0e63afe. A devnet lookup on Portfolio now lists Fathom's own reconciled fills for that address, newest slot first, grouped by transaction with a native SOL net, fee and a Solana Explorer link. New: `POST /api/ledger` (devnet only, read-only, validated address, 503 without a database), `apps/web/lib/ledger-view.ts` (pure grouping and formatting) and `LedgerPanel`.

- PASS ledger-view unit tests, wallet e2e (chromium and mobile) for newest-first order, the empty state and mainnet hiding the panel, lint, typecheck.
- PASS live: `/api/ledger` for the funded devnet wallet returned the earlier sink smoke events (withdrawal -10000000 and fee -5000 lamports) and, after CP-12c, the Orca swap events. A mainnet request returns 400.
- Other e2e specs intercept `/api/ledger` by default so no spec depends on a database.

## 16 December 2026 · Wallet logos VERIFIED

Connect buttons on Trade and Portfolio, and the connected-wallet chip, show the wallet's own Wallet Standard `icon`. `safeWalletIcon` accepts only a bounded base64 image data URI (svg, webp, png, gif). Remote, script, malformed and oversized icons fall back to the wallet's initial and never trigger a request.

- PASS unit (3) and e2e on both pages: a data-URI icon renders as the button image, a hostile `https` icon renders the initial and produces no request, the chip shows the logo after connecting.
- NOT RUN with real wallet extensions (Phantom, Solflare, Backpack): only fixture wallets. Their icons are standard data URIs, which the same code path handles.

## 16 December 2026 · CP-12c VERIFIED Orca SOL to devUSDC devnet swap (D18)

FT-11 / FT-12 / US-07 / US-08. Commits 3686f26 (builder and rehearsal) and ff31613 (settlement, reconcile, UI). Research found a live devnet Orca Whirlpool, pool 3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt (SOL/devUSDC mint BRjpCHtyQLNCo8gqRUr8jtdAj5AjPYQaoqbvcZiHok1k, tick spacing 64). Jupiter still has no devnet liquidity.

- Added `packages/execution/orca.ts` (decoder, PDAs, instruction builder, effect checks), `orca-rehearse.ts` (two simulations: a probe with minimum 1 for the pool estimate, then the reviewed minimum at 1% slippage), `readOrcaEvidence`/`orcaEvidence` (packages/solana), `orcaReceipt` (portfolio settlement), `reconcileOrcaAttempt` and a `route: "orca"` branch of `/api/reconcile`, ledger event kind `rent` (additive in EventV1), Trade UI copy and fields, Portfolio ledger labels for the swap legs and devUSDC.
- The transaction wraps SOL in a one-use seeded account, creates the devUSDC token account idempotently, swaps through the pinned pool and closes the wrap. The builder refuses any program outside system, token, associated token and whirlpool. The rehearsal refuses signing unless the simulated wallet delta equals spend plus fee plus rent, devUSDC received is at least the minimum, the wrap is closed and the fee is within the 1,000,000 lamport cap.
- Reconcile accepts a fill only when finalized wallet SOL, devUSDC and refreshed balances reproduce spend, minimum, fee and the cluster's token account rent exactly (rent only when the account did not exist). A failed transaction keeps only the fee.
- PASS unit: orca (12), orca-rehearse (4), settlement (11, orca 4), solana evidence (9), reconcile (6), ledger-view (7). PASS lint, typecheck, test:unit.
- PASS live read-only simulation (`packages/execution/probe-orca.mjs`): 0.01 SOL returned 0.223653 devUSDC, an impossible minimum failed with AmountOutBelowMinimum.
- PASS live funded devnet run with the owner's authorized wallet 3LESzooUojjdCmGMyAdo2uWLDCHvgiLSsZoyU3Dm4L6H, spend 0.01 SOL, fee cap 1,000,000 lamports, plus devUSDC token account rent 754,475 lamports (disclosed to the owner as an addition to the earlier terms, devnet funds only). Signature 255RmxCThcMEy8MYaTDFthEBw86J9LjT88ApyPPPRVzvpeD5VFaPCAjEANL9HKCEKocvQa4zcRav5Y3Xycdqf6cq: approve 200 submitted once, reconcile reconciled.
- PASS decoded effects (independent RPC read): wallet delta -10759475 lamports (spend 10000000, fee 5000, rent 754475), devUSDC +223654, no wrapped SOL account left. PASS actual reconciliation: the ledger gained swap SOL -10000000, swap devUSDC +223654, fee -5000 and rent -754475 once, shown on Portfolio.
- NOT RUN with a browser wallet extension. NOT RUN the sell side (devUSDC to SOL). The devnet pool is shared test liquidity and can change.
- Known limits: pool price is its own and differs from the mainnet Jupiter quote shown for reference. The estimate-to-minimum slippage is a fixed 1%.

## 16 December 2026 · Screenshots and README refresh VERIFIED

README screenshots regenerated from the running app with `scripts/capture-screenshots.mjs` (Discover heatmap, trending pools, Research, Trade with a connected wallet, Portfolio with the live devnet ledger, mobile Trade, wallet connect logos). The old Trade, Portfolio and mobile Trade webp images are removed. The wallet capture uses two demo wallets with illustrative logos, labeled as such in the README. The rehearsal in the Trade capture is a real devnet simulation and nothing is signed.
- Next: sell side of the Orca route, a browser wallet extension pass, then CP-15.

## 16 December 2026 · Cumulative gates after CP-12c/CP-14d

- PASS lint, typecheck, test:unit (web 35, plus package suites), test:integration (6, Docker PostgreSQL 17), build, CI=1 test:e2e 62/62 (chromium and mobile, production server, loopback CoinGecko stub).
- NOT RUN: real browser wallet extension, devUSDC to SOL, mainnet (out of scope).
- Next executable action: sell side of the Orca route behind the same review and reconcile gates.

## 16 December 2026 · Screenshot correction VERIFIED

Owner feedback: the wallet captures showed placeholder wallet names (Aurora, Basalt). Regenerated the Portfolio, wallet connect, Trade and mobile Trade images with stand-ins named Phantom, Solflare and Backpack using the icons from the official `@solana/wallet-adapter-*` packages (`scripts/wallet-icons.json`). The Trade captures now keep only the top of the page: desktop Trade is clipped to 820x1165 to match the Portfolio image and mobile Trade to the height of the mobile landing image (1082x2202). The README states that the capture uses stand-ins because a headless browser has no wallet extensions. PASS visual inspection of all four. NOT RUN: a capture from a real wallet extension.

## 16 December 2026 · CP-12d VERIFIED buy side (devUSDC to SOL) on the pinned Orca pool

FT-11 / FT-12 / US-07 / US-08. Commit d4fdc4b. Trade's Buy SOL tab now rehearses and, after approval, relays a devUSDC to SOL swap on the same pool. Same review, approval and reconcile gates as the sell side, no new dependency and no new program.

- **Builder.** `side: "buy"` swaps with `a_to_b` false, the maximum sqrt price limit and tick arrays that walk upward. The wrap is funded with its rent only and the devUSDC token account is not created. Only system, token, associated token and whirlpool programs may appear.
- **Rehearsal.** Refuses to build a review without enough devUSDC (`reason: "Insufficient devUSDC"`, no transaction). A probe with minimum 1 plus the fee gives the SOL estimate. The reviewed minimum is 1% below it. Signing needs the final simulation to spend exactly the devUSDC input, return at least the minimum, close the wrap and stay within the fee cap.
- **Settlement.** `orcaReceipt` with `side: "buy"` records swap devUSDC (negative), swap SOL (gross, positive) and the fee, with no rent. It requires finalized devUSDC before minus after to equal the reviewed spend and SOL received at least the minimum. Extra SOL is accepted, a different devUSDC spend is not. A failed buy keeps only the fee. `/api/reconcile` takes an optional `side` (default `sell`).
- **UI.** Buy SOL shows the buy-specific copy, `Spend 0.2 devUSDC · Pool estimate … SOL · Minimum … SOL`, the net lamport gain and the devUSDC spent. The rehearsal result carries `side`, `input` and `output` (`devUSDC`/`SOL`). The unused memo-only rehearsal was removed.
- PASS unit: orca 17 (buy: tick arrays, instruction layout, effects), orca-rehearse 7, settlement 14, reconcile 7, ledger-view 8, plus the earlier suites (execution 35, portfolio 25, web 36+). PASS e2e quote spec (chromium and mobile) including a Buy SOL flow with approve and a `side: "buy"` reconcile body.
- PASS live read-only: the buy swap simulated against the real program (0.2 devUSDC about 0.0089 SOL, an impossible minimum fails with AmountOutBelowMinimum).
- PASS live funded devnet run, wallet 3LESzooUojjdCmGMyAdo2uWLDCHvgiLSsZoyU3Dm4L6H, 0.1 devUSDC (a no-value test token), fee 5,000 lamports, no rent, no new account. This is a different direction and asset than the owner's original terms, within the same wallet, devnet, size and fee cap, and it is disclosed here. Signature 2NTseQrP83AcW2YyaN4e4VErUaBVh476cfAEcKfcaTzx6Wsh4v4bwSLGBRqxJ46BWjABHwuPSJbJCuNhmvHd4uWj: approve 200 submitted once, reconcile reconciled.
- PASS decoded effects (independent RPC read): wallet SOL +4,448,259 lamports (4,453,259 received, 5,000 fee), devUSDC 223,654 to 123,654, no wrapped SOL account left. PASS actual reconciliation: the ledger gained swap devUSDC -100000, swap SOL +4453259 and fee -5000 once, shown as Swapped, Received and Network fee on Portfolio.
- NOT RUN with a browser wallet extension. The pool is shared test liquidity and can change.

- Cumulative gates after CP-12d: PASS lint, typecheck, test:unit (contracts 9, portfolio 25, markets 31, solana 9, execution 35, web 37), test:integration (6), build, CI=1 test:e2e 64/64. Screenshots regenerated, including desktop-trade-buy.png (a live Buy SOL rehearsal, simulated and not signed).
- Next executable action: approve once with a real browser wallet extension on devnet (owner wallet needed), then CP-15 tracker execution research.

## 16 December 2026 · CP-15a VERIFIED tracker verification (research only)

FT-05 / FT-12 / US-02. The LOI row asks for per-mint release evidence, bidirectional routes, scaled fills and explicit unavailable states. Execution is devnet-only (D14) and no tracker has a devnet market, so CP-15 is split: 15a verifies the mint and routes read-only on mainnet and keeps execution unavailable, 15b (execution) stays open and NOT APPLICABLE until a devnet venue exists.

- **Module.** `packages/execution/tracker.ts` (pure `assessTracker`, `parseMint`, `effectiveMultiplier`, and adapters `readMintFacts`, `readRoute`), `GET /api/research/tracker` (60 second cache, requests deduplicated, sequential route reads at the provider's one request per second), and a Tracker verification panel on Research.
- **Checks.** Mint identity (program, on-chain symbol against the CoinGecko mint), pause control, transfer hook, default account state, scaled amounts (multiplier in effect now, pending change warning), issuer powers (mint, freeze, permanent delegate), sell and buy route samples with price impact against a 1% review limit, and execution (always unavailable). The verdict is verified, blocked (any failed check) or incomplete (mint unreadable). It never claims execution.
- **Real finding.** The NVDAx mint is a Token-2022 mint with scaled UI amounts (multiplier 1.00282, the last change took effect on 2026-12-02), a permanent delegate, freeze and mint authority, pausable config (not paused), an unset transfer hook and new accounts that start usable. Raw units have 8 decimals. Wallets show raw times the multiplier, so fills must record raw units and the multiplier at that slot. Both routes quote through Jupiter with impact under 0.2%.
- PASS unit: tracker (13: real NVDAx shape, rejected accounts, bigint timestamps from the RPC client, paused and wrong symbol blocked, hook and frozen warnings, unreadable mint incomplete, missing route unavailable, route reader failure modes). PASS e2e research spec (chromium and mobile): checklist with text statuses, unavailable route and execution, a 429 shows a retryable message without a verdict, no horizontal overflow, no console errors. Other specs stub `/api/research/tracker` so none depends on a provider.
- PASS live read-only: mainnet mint read and both Jupiter quotes returned the findings above through `/api/research/tracker`. An unreadable mint and missing keys produce incomplete and unavailable states, not guesses.
- NOT RUN: a tracker fill (devnet has no market and mainnet execution is out of scope), scaled-fill reconciliation against a real fill, other trackers than NVDAx.
- Known limits: the 1% impact limit and sample sizes (a tenth of one raw-unit token, 1 USDC) are review defaults. Route quotes are indicative. The comparison percentage still treats one UI token as one share, which is the issuer's design.

- Cumulative gates after CP-15a: PASS lint, typecheck, test:unit (contracts 9, portfolio 25, markets 31, solana 9, execution 48, web 37), test:integration (6), build, CI=1 test:e2e 68/68. Screenshots regenerated (Research now shows the Tracker verification checklist).
- Next executable action: CP-16 Phoenix market state, funding and read-only account health (research, no execution), or CP-15b if a devnet tracker market is found.

## 16 December 2026 · CP-16a VERIFIED Phoenix perpetual market state (research only)

FT-05 / US-02 / US-09. LOI row 16 asks to compare venue marks, units and account equity and to test a feed gap. It is split: 16a is market state (this entry), 16b is read-only account health.

- **Source.** Phoenix public REST API (`https://perp-api.phoenix.trade`). Six unauthenticated reads per refresh: market spec, latest stats, order book, mark price (with its slot), eight funding rates and exchange status. Nothing signs, authenticates or sends. Phoenix's terms restrict access by region (US, Canada and UK are named in the plan), so the screen says Fathom only reads public data and cannot place perpetual orders.
- **Module.** `packages/markets/phoenix.ts`: zod validated adapter (`readPerp`, `normalize`) with an injected transport, and pure helpers `bookImpact` (walks the book for a USD size, reports partial depth instead of extrapolating), `feedHealth` (statistics older than 60 s is stale, book and mark slots more than 150 apart is a gap), `dailyCarry` and `comparePerp`. `GET /api/research/perp` adds the FMP share reference and the US session, caches 5 s and dedupes requests. The Research page shows a Perpetual card in place of the old placeholder and a Perpetual market panel.
- **Units and signs.** Prices are USD per contract and one contract tracks one NVDA share, as the venue states. Lot size comes from `baseLotsDecimals` (0.001). A positive funding rate means longs pay shorts, checked against the venue rule (mark above index) on the captured sample. The hourly figure is one eighth of the quoted 8 hour rate. Daily carry on $1,000 is shown with the payer named.
- **Comparison.** Mark versus venue index, and mark versus the FMP share reference. The second is labeled "change versus the last regular close, not a basis" while the US cash session is closed, because the venue prices from its own book after hours. A stale or gapped feed, an inactive market or a missing reference withhold both percentages with the reason.
- **Real finding.** NVDA-PERP: 20x up to 31,975 contracts then 1x tiers, cross margin, taker 0.035 percent, maker 0.005 percent, hourly funding about +0.004 percent (longs pay), annualized about 37 percent, open interest about 10,921 contracts, a $10,000 order has about 2.6 bps of slippage. The exchange status reports `gated: true`, which the venue documents as restricted access, so Fathom never offers a trade.
- PASS unit: phoenix (18: captured NVDA fixture, units, funding sign, depth walking, partial depth, stale and gap, comparison withholding, rejected symbol before any request, unknown market, outage, invalid payload, failed status read).
- PASS e2e: research spec 16/16 on chromium and mobile (the panel shows units, funding direction, depth and no actions, a feed gap warns and withholds comparisons, a venue failure shows a retryable card and the rest of the page stays).
- PASS live read-only: `/api/research/perp` against the real venue returned the figures above. Fixture `packages/markets/fixtures/phoenix-nvda.json` is replay evidence captured 16 December 2026 from the same API.
- NOT RUN: account equity and health (CP-16b), WebSocket streams and resync, any market other than NVDA, a regular-session comparison (captured while the US market was closed).
- Known limits: the freshness windows (60 s, 150 slots) and the $1,000 and $10,000 depth samples are review defaults. Funding history is the last 8 hours only.

- Cumulative gates after CP-16a: PASS lint, typecheck, test:unit (contracts 9, portfolio 25, markets 49, solana 9, execution 48, web 37), test:integration (6), build, CI=1 test:e2e 74/74. Screenshots regenerated (Research is now clipped to the comparison cards, with separate Perpetual market and Tracker verification images).
- Next executable action: CP-16b read-only Phoenix account health. Validate parsing against one live trader account found from public chain data, then keep a redacted fixture.

## 16 December 2026 · CP-16b VERIFIED Phoenix account health (read only)

FT-07 / US-09. Closes CP-16. The Portfolio page gains a Phoenix account section for mainnet lookups.

- **Behavior.** On Portfolio with the Mainnet network selected, a "Phoenix perpetual account" section explains that pressing "Check Phoenix account" sends the public address to Phoenix's public API (D22). Nothing is requested before the press and nothing is stored. The result shows, per non-empty subaccount, the venue's portfolio value, effective collateral, withdrawable amount, maintenance and initial margin, unrealized PnL, unsettled funding, the venue's risk state and tier, and the largest positions with side, size, entry, value and the venue's liquidation price (or "None reported").
- **Derived values.** Only margin buffer (effective collateral minus maintenance margin) and maintenance margin as a percent of collateral. No liquidation price is computed from leverage, and the venue's equity is not added to wallet holdings.
- **Module.** `packages/markets/phoenix-account.ts` (`readAccount`, pure `summarize`) and `POST /api/phoenix/account` (JSON only, address validated, 15 requests a minute, no caching). Lot sizes are read for the listed positions so sizes show as contracts, and fall back to lots when a market read fails. At most 10 subaccounts and 12 positions each are listed, with counts of what is omitted.
- **Real finding from a live check.** One public trader account was read to validate the shape, and nothing from it is stored. Empty subaccounts omit their `positions` list (the first parser rejected the whole account until that was defaulted), and a single account can hold 61 subaccounts (18 non-empty) and over 100 positions, hence the caps. `riskState` was `healthy` with tier `safe`. An address with no Phoenix account returns state `uninitialized` with no subaccounts.
- PASS unit: phoenix-account (12: synthetic fixture in the live shape, empty subaccounts skipped, sign and side, buffer and usage, no usage for non-positive collateral, unregistered account, missing positions list, caps and ordering, malformed amount rejected, lot reads limited to open positions, failed lot read tolerated, bad address rejected before any request, mismatched authority refused, unknown/outage/invalid reasons).
- PASS e2e: wallet spec adds two cases (mainnet only, nothing requested until pressed, figures and none-reported liquidation, unregistered account message, failure shows no figures).
- PASS live read-only: `/api/phoenix/account` returned the capped summary for a real account, a registered-false result for an empty address and 400 for an invalid one.
- NOT RUN: a wallet that actually holds a Phoenix account connected through a browser wallet, WebSocket trader updates, stress of account health under price shocks (CP-17).
- Screenshot `docs/assets/desktop-portfolio-phoenix.png` uses synthetic values behind stubbed routes so no real trader is published.

- Cumulative gates after CP-16b: PASS lint, typecheck, test:unit (contracts 9, portfolio 25, markets 61, solana 9, execution 48, web 37), test:integration (6), build, CI=1 test:e2e 78/78. Screenshots regenerated, plus desktop-portfolio-phoenix.png (synthetic values).
- Next executable action: CP-17 needs an owner decision (Phoenix eligibility and an environment for margin rehearsal). Otherwise approve once with a real browser wallet extension on devnet (owner wallet needed).

## 16 December 2026 · Real wallet extension pass prepared (owner run)

The owner asked for the real-wallet devnet approval. It needs their browser, extension and funded devnet account, which the agent cannot operate, so the step stays NOT RUN. A runbook with proposed terms (wallet, size, fee cap, recovery) and the evidence to record is in docs/TESTING.md. The app is running at http://localhost:3000.
- Next executable action: the owner runs the pass and reports the two signatures and what the extension prompt displayed.

## 16 December 2026 · CP-17a VERIFIED paper perpetual simulation and margin parity

FT-13 / US-09. LOI row 17 asks for perp simulation, margin parity, cancel, exit and withdrawal rehearsal. It is split: 17a is the paper simulation with margin parity (this entry). 17b (cancel, exit, withdrawal) needs a venue environment and stays open.

- **Margin rule found and checked.** From one public Phoenix trader state read plus the market specs: position initial margin is notional over the market's first-tier maximum leverage, maintenance margin is the venue's maintenance factor (50 percent for the markets checked) of that, equity is collateral plus unsettled funding plus unrealized PnL, and an isolated position is liquidated where equity meets maintenance margin. For 14 distinct single-position subaccounts (long and short, crypto, equity, commodity) the modeled liquidation price matched the venue's reported one within 0.05 percent, and initial margin, maintenance margin and equity matched. A 104-position cross-margin subaccount matched the venue's maintenance margin, initial margin and equity totals.
- **Real finding.** My first short-side formula was wrong by 4 to 40 percent (it treated maintenance as reducing the short's requirement). The parity check against the venue's own liquidation prices caught it before it reached the UI, which is why the fixture covers both sides.
- **Module.** `packages/portfolio/perp.ts` is pure: `requirement`, `evaluate` (cross margin over all legs), `isolatedLiquidationPrice`, `stress` (uniform moves), `uniformLiquidationMove` (exact root, buffer is linear in the move), `fundingPerDay` and `simulateOpen` (fill from book depth, taker fee from collateral, initial margin check, partial fills). Sizes beyond the first leverage tier are refused because that rule is not modeled.
- **Web.** `POST /api/simulate/perp` ({side, notionalUsd, collateralUsd}) reads the cached venue state, refuses with 409 when the feed is stale, out of sync or the market is inactive, walks the live book and returns the modeled result and a stress table. The Research perpetual panel gains a "Simulate a paper position" form. Shared 5 second read in `apps/web/lib/perp-read.ts`, also used by the market route.
- **Parity fixture.** `packages/portfolio/fixtures/venue-margin-parity.json` is anonymous (no address, market parameters and sizes only) replay evidence captured 16 December 2026.
- PASS unit: perp (29: 14 single-position venue parity cases, cross margin totals over 104 legs, hand calculation, long and short liquidation solving equity = maintenance, no price for a long that cannot reach one, tier and input refusals, uniform move is the exact root, hedged account, funding signs, fee and margin check, partial fill, no depth, oversize, invalid input). PASS markets (maintenance factor read from the venue spec).
- PASS e2e: research spec 11 cases on each of chromium and mobile including the request terms, accepted, refused and partial results, and stale feed, unmodelable order and outage with no figures.
- PASS live read-only: `/api/simulate/perp` against the live book returned fills with slippage, margin, a liquidation price and a stress table, a partial fill for a very large order, and 400 for invalid input.
- NOT RUN: cancel, exit and withdrawal rehearsal (17b), funding charged over time into equity, tiers beyond the first, any venue order. The simulation does not predict the venue's accept or reject decision for an order, only the margin arithmetic.
- Known limits: the fee is charged from collateral as an estimate. The rule was checked on healthy accounts, so behavior near or past maintenance (venue risk states other than healthy, backstop and liquidation fees) is not verified. Limit order margin is not modeled.

- Cumulative gates after CP-17a: PASS lint, typecheck, test:unit (contracts 9, portfolio 54, markets 61, solana 9, execution 48, web 37), test:integration (6), build, CI=1 test:e2e 84/84. Screenshots regenerated, plus desktop-research-perp-sim.png (live book).
- Next executable action: CP-17b needs a venue environment (owner decision). Unblocked alternatives: CP-21 alerts (watchlist and thresholds on the verified feeds) or CP-22 versioned reports. Real wallet extension pass waits for the owner.

## 16 December 2026 · CP-21a VERIFIED local alerts and inbox

FT-15 / US-11. LOI row 21 (watchlist, thresholds, inbox, optional push) is split. 21a (this entry) is rules, crossing, cooldown, consent, privacy and inbox, stored in the browser. 21b (server-side per-owner rules, checks while the app is closed, optional push) stays open because Fathom has no authenticated owner identity (D24).

- **Module.** `packages/portfolio/alerts.ts` is pure: `addRule` (metric allow-list, finite threshold, negative only for funding, cooldown 5 minutes to 7 days, duplicates refused, 20 rule cap), `evaluate` (fires only when a condition turns from not met to met, strict comparison, first reading is a baseline and never fires, cooldown holds repeats back and counts them, inbox capped at 100, deterministic event ids), `setConsent`, `markAllRead`, `clearInbox`, and `parseStore` (strict zod, unknown shapes return null).
- **Withholding.** A reading that is stale (10 minutes for SOL, 2 minutes for the perpetual), future dated, non-finite or missing changes no state and is listed as "not checked". `apps/web/lib/alert-readings.ts` drops SOL observations that are not fresh and perpetual readings unless the feed health is fresh.
- **Web.** `/alerts` (new nav link) shows the latest readings with source and observation time, the rules, the inbox, an on/off switch, "Check now" and "Delete all alert data". It checks on open and every minute while the page is open. Rules live in `localStorage` key `fathom.alerts.v1`. The only requests are plain GETs to `/api/sol` and `/api/research/perp`, so thresholds never leave the browser. Unreadable saved data is reported and left untouched until the user deletes it.
- PASS unit: alerts (18: rule validation, baseline, single fire, strict thresholds, cooldown and re-fire, idempotent evaluation, independent rules, stale/future/invalid/missing/wrong metric, tighter perpetual window, consent off and fresh baseline on return, no account figures in events, inbox cap, round trip and tampered data), alert-readings (2).
- PASS e2e (6 cases on chromium and mobile): one message per crossing with repeats held back and persistence across reload, stale and gapped readings never count, off and on, requests carry no rule data and no notification or wallet prompt, invalid and duplicate refusals and corrupt storage never overwritten, delete all and no horizontal overflow at 412 px.
- PASS cumulative: lint, typecheck, unit (contracts 9, portfolio 72, markets 61, solana 9, execution 48, web 39), integration 6, build, `CI=1` e2e 96/96. Screenshots regenerated (header now has Alerts) plus `desktop-alerts.png` using stubbed readings behind a clearly synthetic label in the README.
- Real finding: the first version rewrote an empty store to `localStorage` after "Delete all", so deletion did not leave nothing. The test caught it and the page now writes only when the store changed.
- NOT RUN: browser push (Notification permission, service worker), server-side rules, checks while no tab is open, evaluation against live providers in a browser run (the e2e stubs both read endpoints, and the live endpoints were exercised separately in CP-16), multi-tab write races, email.
- Known limits: alerts only evaluate while the page is open. Two tabs can overwrite each other's rules. Clearing browser data deletes alerts.
- Next executable action: CP-22a versioned reports (FT-16) or, with an owner decision on authentication, CP-21b.

## 16 December 2026 · CP-21b VERIFIED wallet-signed sessions, server-side alerts and background worker

FT-15 / US-11, D25. The owner asked for CP-21b after the authentication blocker in D24. Optional push is split off as CP-21c because it adds a separate provider (push service, VAPID keys, service worker) and its own consent and revocation tests.

- **Sign-in.** `POST /api/auth/challenge` builds and stores the text server side (domain, nonce, 5 minute lifetime, "does not authorize any transaction, transfer or spending"). The page re-reads that text against the exact template, the connected address and its own host before the wallet is asked to sign (`checkChallengeMessage`), and refuses a wallet that signs different text. `POST /api/auth/verify` consumes the challenge once (even if the signature fails), verifies the ed25519 signature with `node:crypto` against the address bytes, and sets an HttpOnly, SameSite=Strict, 7 day cookie holding a random token. Only the token's SHA-256 is stored. This is message signing only: no transaction, no cluster, no submission path.
- **Server alerts.** `alert_store_v1` holds one version 1 store per wallet with a revision, written by compare and set. `GET/PUT/DELETE /api/alerts` and `POST /api/alerts/check` take the owner only from the session cookie. State changing routes require a same-origin `Origin`, JSON content type and a rate limit. `PUT` validates with the same strict `parseStore` as the browser path.
- **Background worker.** `scripts/alerts-worker.mjs` (`pnpm alerts:worker`) calls `POST /api/alerts/tick` every minute with `ALERTS_TICK_TOKEN` (32 or more characters, compared in constant time, endpoint disabled when unset). The tick reads the public feeds once, walks owners with alerts on in stable pages (cap 2,000) and applies the same pure `evaluate` with retry on a concurrent edit. It returns counts only.
- **UI.** Alerts page gains "Where your alerts are kept": wallet buttons for any wallet with `solana:signMessage`, signed-in state, sign out, one-time "Move them to my account" for browser alerts, and a notice when a session ends or a concurrent edit is replaced. Signed out, behavior is exactly CP-21a.
- PASS unit: solana auth (6: template, field injection refused, signature accepted only for the exact text and address, malformed refused), web session and limiter (5), runCheck (5: creates nothing for empty owners, baseline then single event, owner isolation, stale, concurrent edit retry and conflict).
- PASS integration against local Postgres (14, was 6): challenge one-use, address-bound and expiring, pending cap, sessions by hash with expiry and logout, per-owner compare and set stores, owner paging, and a full background pass with two owners.
- PASS e2e (7 cases on chromium and mobile): sign in, add, reload, sign out and in again, delete all, with cookie flags and no cookie in `document.cookie`; two wallets and a signed-out visitor cannot read or change each other's alerts (forged owner in the body is ignored); replayed, borrowed-address, wrong-key, altered-text, cross-site, missing-Origin and wrong-content-type sign-ins are refused; a hostile challenge text is never signed; move browser alerts once; revoked session falls back to browser mode; tick needs its token.
- PASS cumulative: lint, typecheck, unit (contracts 9, portfolio 72, markets 61, solana 15, execution 48, web 49), integration (14), build, `CI=1` e2e 110/110 (run twice).
- PASS live read-only plus local database, run once: a throwaway key signed in against the production build and the development database, saved one rule seeded so SOL/USD crossed, and `pnpm alerts:worker -- --once` returned owners=1 changed=1 events=1 with a real SOL reading. The inbox held one message, a second tick changed nothing, then DELETE, logout and the 401 after logout were checked and the data removed. No token was printed.
- Real findings fixed: the shared rate limit made parallel tests return 429, so the limit is now `AUTH_RATE_PER_MINUTE` (default 20, the test server sets 1000). A background check could overwrite an optimistic edit on the page, so a check result is ignored if a save is running or the revision moved. The integration test first asserted global event counts and was polluted by other owners in the shared test database, so it now asserts only on its own owners.
- NOT RUN: a real wallet extension signing the message (the e2e wallet is a stand-in holding a real key, so the server proof is real and the extension prompt is not, see the owner runbook step), HTTPS with the Secure flag in a deployed host, more than one app instance (rate limits and the tick guard are per process, the database guards writes), session revoke-all, email or push delivery, load beyond 2,000 owners per tick.
- Known limits: alerts are checked only by a running worker or an open signed-in page. A wallet that lost its key loses access to the stored alerts by design. The inbox stores event text only.
- Next executable action: CP-22a versioned reports (FT-16), or CP-21c push after an owner decision on adding a push provider. The owner's real-wallet pass now also covers the Alerts sign-in.

## 16 December 2026 · CP-21c IN_PROGRESS optional browser push for alerts (implemented, real-device proof NOT RUN)

FT-15 / US-11, D26. The owner asked "what is a push provider" and then said "do that"; I read that as approval to build CP-21c (the alternative offered was CP-22a). The push provider is not a company we sign up with: it is the browser vendor's own push service (Google, Mozilla, Apple, Microsoft), reached with a VAPID key pair that we generate. No account, no paid plan.

- **Server.** `web-push` 4.0.0 (exact) behind `apps/web/lib/push-sender.ts`. Table `push_subscription_v1` (migration 0003), at most 5 per wallet, an endpoint belongs to the last wallet that saved it. Routes `GET /api/push/key`, `POST|DELETE /api/push/subscribe`, `POST /api/push/status`, `POST /api/push/test`, all signed-in, same-origin and rate limited. Only https endpoints on an allow-listed browser push host, with no port or credentials, are accepted (SSRF guard). The tick and the signed-in check call `ownerNotifier()` after an event is stored; a failing push never undoes an alert. A 404 or 410 from the push service deletes that subscription.
- **Privacy.** The default notification says only that a saved alert crossed. The alert text is sent only to a browser whose owner ticked "Show the alert text". One summary is sent per subscribed browser, not one per event. Delivery is best effort (TTL 1 hour, 5 second timeout).
- **Browser.** `public/sw.js` shows a notification for every push (required by browsers), caps text lengths, and on click opens only `/alerts`, never a URL from the payload. `app/alerts/notifications.tsx` is inside the signed-in account panel. It is off by default, asks for browser permission only when the button is pressed, and has states for unsupported, not configured on the server, blocked, off and on, with detail choice, test and turn off.
- **Config.** `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`. Keys were generated into `.env.local` without printing them. `VAPID_SUBJECT` is blank, so push stays off here until the owner sets a contact (`mailto:` or https). `scripts/vapid-keys.mjs` prints a fresh pair. The test server generates throwaway keys.
- PASS unit: web 64 (was 49): payload and generic body, subscription validation (SSRF cases), delivery cleanup of gone endpoints, test notification, VAPID config and send options, and the service worker run against a fake `self` (malformed payloads, caps, click target).
- PASS integration against local Postgres (16, was 14): push subscriptions per owner, cap, moving between wallets, removable only by their owner; a background pass notifies once per crossing, not on repeats, and a throwing notifier leaves the inbox intact.
- PASS e2e (5 cases on chromium and mobile, run 3 times each without retries): off by default, turn on, reload, detail choice persists, turn off; denied permission saves nothing; server without keys shows an explanation and no button; non-vendor, http, IP, port and credential endpoints get 400 and anonymous callers 401; another wallet cannot see or remove my subscription. PushManager and the permission prompt are stand-ins.
- PASS cumulative: lint, typecheck, unit (contracts 9, portfolio 72, markets 61, solana 15, execution 48, web 64), integration (16), build, `CI=1` e2e 120/120.
- Real findings fixed: the detail checkbox updated only after the network round trip, so a click looked like it did nothing on mobile; it is now optimistic and reverts with a message on failure.
- NOT RUN: a real push to a real Chrome, Firefox or Safari (needs `VAPID_SUBJECT`, a real permission grant and the push service), a lock screen check, iOS home-screen install, push over HTTPS on a deployed host, more than one app instance. See the owner runbook in TESTING.
- Next executable action: owner sets `VAPID_SUBJECT`, runs the real-browser steps in TESTING and records the result. Independent next slice: CP-22a versioned reports (FT-16).

## 16 December 2026 · CP-22a VERIFIED versioned, evidence-bound reports

FT-16 / US-12, D27. The owner asked for the blockers to be kept in a separate document ([BLOCKERS](BLOCKERS.md), new) and to continue with what can be done next. CP-22 is split. 22a is the deterministic report with no model. 22b (optional Gemini summaries) stays open and is bounded by what 22a produces.

- **Report.** `packages/portfolio/report.ts` is pure. `buildReport` turns dated readings into fixed-sentence claims, each citing named evidence (value, unit, source, observation time, visibility). A reading that is missing, older than 15 minutes when the report is built, or dated in the future produces a limitation and no claim. With nothing usable the report says it makes no claims. `verifyReport` rejects a claim that states a number its cited evidence does not format to, an unknown or duplicate evidence ID, a duplicate claim ID, and evidence that supports no claim.
- **Versions.** The version ID is the SHA-256 of the report content without the build time, so rebuilding identical readings does not add a version. History is newest first, capped at 20, with a field-level diff of evidence between a version and the one before it. Saved history is read only if every stored report still verifies, so an edited claim is refused whole and not overwritten.
- **Sharing.** Downloads (Markdown and JSON) go through `publicView`, which removes private evidence and every claim that cites it and states the omission. 22a has no private inputs yet, the rule is proven in unit tests so a later private source cannot leak through export.
- **UI.** `/reports` (header link added). Nothing is requested until the user presses the button. Claims carry numbered links to the evidence list with source and observation time. Limitations, versions and the change list are shown. The header link sizes were tightened because seven links overflowed the Pixel 7 width.
- PASS unit: portfolio 87 (was 72, +15 report cases: fixed-form claims, stale, future and missing handling, direction wording, forged number, borrowed number, unknown and duplicate IDs, hash ignores build time, version cap and dedupe, forged store refused, diff, public view, Markdown). Web 66 (was 64, +2 evidence adapter cases including withheld comparison, stale share, bad dates and types).
- PASS e2e (6 cases on chromium and mobile): no request before the button, claims and links, reload keeps the version, unchanged readings save nothing, a changed reading lists what moved and an older version can be opened, stale and missing feeds become limitations, all sources down produces an empty report with reasons, Markdown download content, a tampered history is refused and left untouched until discarded.
- PASS cumulative: lint, typecheck, unit (contracts 9, portfolio 87, markets 61, solana 15, execution 48, web 66), build, `CI=1` e2e 132/132. Integration not re-run (no database code changed).
- Real findings fixed: on the mobile viewport the second version button could not be clicked because the header overflowed and shrank the layout viewport, so the header links got tighter padding. A test read the saved history before the async hash finished and was made to wait for the report first.
- PASS live read-only, run once against the production build with no stand-ins: the page built a report with real SOL / USD (CoinGecko), NVDA-PERP mark and funding (Phoenix) and the NVDAx tracker price (CoinGecko), each with its observation time. The share reference was not available in that run, so the report listed two limitations and stated the tracker price without a comparison. That is the designed fallback, but it means the full tracker-versus-share sentence was proven by e2e stand-ins only.
- NOT RUN: the live tracker-versus-share claim, server-side or per-wallet storage of versions, a share link, the Gemini summary (22b). Known limit: outside regular trading hours the share reference is older than 15 minutes, so the NVDAx comparison claim is replaced by a tracker-only claim and a limitation, which is the honest result but less informative.
- Next executable action: CP-22b optional Gemini summary accepted only if every number and source in it appears in the report evidence, with the report itself as the fallback. The owner-side items are in [BLOCKERS](BLOCKERS.md).

## 16 December 2026 · CP-22b VERIFIED optional evidence-checked Gemini summaries

FT-16 / US-12, D13, D28. The owner asked for CP-22b. A summary is optional, written on request for one report, and shown only if it passes the same kind of number check as the report itself. The deterministic report stays the authoritative statement. No model has access to signing, orders, wallets or balances.

- **Input.** `POST /api/reports/summary {report}`. The report is untrusted: it must parse strictly (`ReportSchema`), verify against its own evidence, fit in 30,000 characters, and is reduced to its `publicView` before use. A report with no claims is refused. The model receives claims, evidence (with a `display` string to copy), limitations and nothing else, inside a `<data>` block that the instructions call data, not instructions.
- **Call.** Server only, `GOOGLE_API_KEY` in a header (never in the URL or body, covered by a test), temperature 0, structured JSON output with a schema, one attempt, 25 second timeout. Failures return only a category (`unavailable`, `blocked`, `rejected`), never the provider's text. Model default `gemini-3.5-flash-lite`, override `GEMINI_MODEL` (validated as a plain name).
- **Check (`packages/portfolio/summary.ts`).** Output must match the strict schema (1 to 6 sentences, each at most 280 characters, each citing evidence IDs). Every cited ID must exist, every number must equal a formatted value of the evidence that sentence cites (so rounding, derived figures, list numbers and "8-hour" are all rejected), a source name (CoinGecko, Phoenix, FMP) may appear only if a cited item comes from it, and links and advice or prediction wording are rejected. One bad sentence rejects the whole summary. The advice rule is a word list, not a proof against every kind of advice, and the page says the text is not advice.
- **Abuse limits.** Same origin and JSON only, 5 requests per minute per client key (`x-forwarded-for`, else shared), a process-wide daily cap (`SUMMARY_DAILY_CAP`, default 200), same-origin check before anything else.
- **UI.** In the report view an optional "Plain-language summary" panel appears only when the server reports a configured key. It states that the public readings go to Google Gemini and nothing from the wallet, shows a button, then the checked sentences with evidence links and "Written by MODEL. Every number and source was checked…". A rejection shows the reason and nothing from the model.
- PASS unit: portfolio 94 (was 87, +7 summary cases: accepted sentences, own arithmetic and borrowed numbers, unknown evidence, wrong source, advice and links, exact schema and whole-output rejection, input shape), web 75 (was 66, +5 Gemini adapter: key in a header only, thought parts ignored, discarded outputs, provider failures leak nothing, config; +4 request parsing: forged, oversized, empty, public copy, daily cap).
- PASS e2e (5 cases on chromium and mobile, against a loopback Gemini stand-in in the test server, which also replaces `GOOGLE_API_KEY` so no test reaches the real provider): request only on demand and only the public report is posted, rejection shown with reason, 429 and 502 explained then retried to success, panel absent when unconfigured, and the endpoint refuses cross-site, non-JSON, malformed, forged and oversized bodies before any model call.
- PASS cumulative: lint, typecheck, unit (contracts 9, portfolio 94, markets 61, solana 15, execution 48, web 75), build, `CI=1` e2e 142/142.
- PASS live provider run: the production build with the real key and live market readings produced checked summaries in 3 of 3 runs at 2 to 4 seconds (earlier model: 1 of 2).
- Real findings: the first default model, `gemini-3.7-flash`, returned 503 "high demand" on most calls (and one call took over 12 seconds), and `gemini-2.5-flash` answers 404 for new keys, so the default is `gemini-3.5-flash-lite`. The model sometimes writes "Coingecko", so source matching is case-insensitive.
- NOT RUN: a hostile prompt in a report label against the real model (labels come from our own code, the browser could still send its own, and the output check is what protects the user), cost accounting (the cap bounds it), behavior behind a proxy with trusted `x-forwarded-for`, summaries for private evidence (none exists yet).
- Next executable action: owner-side items in [BLOCKERS](BLOCKERS.md) (real wallet pass, real push, Phoenix decision, tracker market, fund data source). Independent agent work left is documentation and limits for CP-23 release rehearsal.

## 16 December 2026 · CP-23 VERIFIED release rehearsal and readiness matrix

FT-17 / US-13 (accessibility, outage), US-01 to US-12 for the matrix, D29. The owner asked for CP-23. Scope is exactly the enabled capabilities. Details, matrix, limits, rollback and sign-off checklist are in [RELEASE](RELEASE.md).

- **Planned and observed.** Gates from TESTING T08: clean rebuild, bundle inspection, backup restore, provider outage, exposure switches, demo reproduction, plus an accessibility gate required by FT-17.
- **PASS clean rehearsal** (`scripts/release-rehearsal.sh`, revision `87e1725`): a clone of committed HEAD with no `.env.local` installs with the frozen lockfile, passes lint, typecheck, unit (302) and a production build with no configuration, then migrates a brand-new database, passes integration (16) and the browser suite (162), builds the image and boots it on the compose network serving `/`, `/alerts`, `/discover` and `/api/sol`. 10 of 10 stages.
- **PASS accessibility.** New `apps/web/e2e/a11y.spec.ts` (axe, `@axe-core/playwright` 4.14.1 pinned, new dev dependency) scans 8 pages and a built report with a summary on desktop and mobile, plus landmarks, one heading and first-tab focus. First run FAILED 9 of 10 on chromium. Real findings fixed: muted text 4.3 to 4.49:1 on panels (colour token raised), brand tag text 4.44:1 on its tinted background (lighter brand), heatmap tile text 3.9 to 4.2:1 (tile colour strength capped from 70 to 52 percent), a note on a tinted panel, and a footer link whose accessible name differed from its visible text (the explicit label was removed and its test locator updated). Rescanned against live data on all 8 pages: 0 findings. Spec result 20 of 20.
- **PASS secret and bundle scan** (`scripts/release-scan.mjs --history`): 57 files and 1.3 MiB of the clean clone's production bundle, tracked files and 107 commits hold none of the 11 configured secret values (checked by name, never printed), no credential-shaped strings, no server-only modules, no source maps, no `NEXT_PUBLIC_` variables. A planted value was detected with exit 1 (self-test). Its first version raised two false positives on connection-string templates, fixed by a stricter pattern.
- **PASS restore** (`scripts/backup-restore-check.sh`): 9 tables and 19 rows equal after dump and restore into a scratch database, which is dropped afterwards.
- **PASS outage and exposure drill** (`scripts/release-drill.sh`): 23 of 23 in a loopback-only network namespace with provider keys blank. See RELEASE for the assertions. The first runs hung on a stale server from an earlier run, so the drill now starts the app in its own process group and kills the group.
- **PASS demo reproduction:** `scripts/capture-screenshots.mjs` regenerated 13 screenshots with live data and stand-in wallets that cannot sign. The first attempt timed out waiting for the perp simulation on a cold development compile, so the script now waits 60 seconds for either outcome. The images were restored and not committed.
- **PASS cumulative:** lint, typecheck, unit (contracts 9, portfolio 94, markets 61, solana 15, execution 48, web 75), integration 16, build, `CI=1` e2e 162/162 (was 142, plus 20 axe cases).
- **Flaky, unresolved (L2).** The "unsigned devnet rehearsal" browser case failed once on the first cold run in the first clean clone and passed on retry. 192 repeated runs of that spec and the landing spec with 4 workers and no retries, and two later full runs, did not reproduce it.
- **NOT RUN:** a real wallet extension (B1), a real push (B2), HTTPS, a second app instance and shared rate limits on a deployed host, a screen reader and manual keyboard pass, a provider licence and attribution review (L1: the CoinGecko link is on Discover only), a hostile prompt against the real model.
- **Unresolved defects:** L1 to L6 in [RELEASE](RELEASE.md), each with FT and US IDs.
- Next executable action: owner decisions in [BLOCKERS](BLOCKERS.md) (B1, B2, Phoenix, tracker market, fund data) and the deploy decision. The agent can then rerun `pnpm release:rehearse`, `pnpm release:drill` and `pnpm release:scan` against the release commit or a deployed build.
