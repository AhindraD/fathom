# Fathom · Verification playbook

**Current scope · 16 December 2026.** Execution development targets Solana devnet only. Mainnet stays research-only. Unsigned inspection and execution development use devnet. No mainnet funding or execution proof is required. Keep signing and submission disabled until the devnet review and authorization gates pass.

**Workspace baseline.** Run in WSL with Node 24.23.0 and pnpm 12.26.0. Use pnpm --filter @fathom/contracts test:unit for CP-02. Root lint, typecheck and unit scripts include both packages. Use an isolated build tree when a dev server is active. Run pnpm db:up and pnpm test:integration before browser tests.

## Gate sequence

1. Preflight with `git status --short --branch`, `git check-ignore -v -- .env.local`, `git ls-files -- .env.local`, `node --version` and `pnpm --version`. Expect an ignore rule and no tracked env path. Never print values.
2. After creating and reviewing the lockfile, use a clean checkout and `pnpm install --frozen-lockfile --strict-peer-dependencies`. Record OS, tool versions and failures.
3. Run the smallest test first via `pnpm exec vitest run <test-file>` with a concrete path. Run `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, then `pnpm test:integration` when adapters or storage exist, and `pnpm build`. On Windows use pnpm.cmd if needed. Record project-specific commands as introduced.
4. Once the UI exists, install its pinned browser with `pnpm exec playwright install chromium`. Use `pnpm test:e2e` against the production build on loopback. Check desktop and mobile widths, keyboard navigation, console errors, rejected actions and recovery. For the marketing landing (CP-01), confirm brand-first hero, Explore/Paper/Live mode copy, fixture labels on honesty demos, focus-visible controls, and that `prefers-reduced-motion` yields a still DepthField (no continuous WebGL animation). Keep sanitized screenshots and traces.
5. Keep external probes separate from default CI. Document their exact commands, permission, cluster, data limits and redacted results when implemented. A successful fixture proves local behavior only. Browser e2e is hermetic: specs intercept our own API routes, and `scripts/test-server.mjs` starts the app against a loopback CoinGecko stub so server-side provider calls (paper prices) never reach the network or the real key. A provider call the stub does not serve returns 404 and fails the run.

## Evidence matrix

| Case | Required demonstration |
|---|---|
| T01 · CP-00–02 | Clean start, no leaked configuration, landing smoke with reduced-motion still frame, schema version rejection, duplicate symbols and exact base-unit round trips. |
| T02 · CP-03–06 | Rate limit, cache expiry, out-of-order bar, split, reference outage, holiday and weekend. Check source age and chart/table agreement. |
| T03 · CP-07–09 | Multiple accounts per mint, wrong cluster, closed account, duplicate page, missing lot, restart and reconciliation against a known portfolio. |
| T04 · CP-10–11 | Hand-worked numbers from SPECS, deterministic time, no look-ahead, insufficient virtual funds and zero live transport calls. |
| T05 · CP-12–15 | Unexpected account changes, stale quote, rejected signature, timeout, failed fee, duplicate event, finalized deltas and scaled units. |
| T06 · CP-16–18 | Venue precision, account-wide health, funding sign, stream resync, partial fills, cancel, close and withdrawal. |
| T07 · CP-19–22 | Unmapped constituent, duplicate basket leg, revoked notification, unsupported AI claim and private report share attempt. |
| T08 · CP-23 | Restore backup, simulate provider outage, test exposure switches, rebuild cleanly, inspect browser bundle and reproduce the release demo. See "CP-23 release gates" below and [RELEASE](RELEASE.md). |

## CoinGecko checks

- **Unit.** `pnpm --filter @fathom/markets exec vitest run coingecko.test.ts nvidia.test.ts` covers plan and host selection, validation, cache, in-flight dedupe, 429 cooldown, onchain pools, token prices, ranges and the NVIDIA alignment rules. `pnpm --filter @fathom/portfolio exec vitest run valuation.test.ts` covers pricing, staleness and unpriced tokens.
- **Live read-only probe (outside CI).** `node packages/markets/probe-coingecko.mjs "/simple/price?ids=solana&vs_currencies=usd"`. It reads `.env.local`, prints status, shape and tiny samples, and never prints the key. Record the endpoint and result in PROGRESS as live read-only evidence.
- **Browser.** E2E stays hermetic: specs intercept our own `/api/*` routes and `scripts/test-server.mjs` points server-side CoinGecko calls at a loopback stub with a fake key, so the real key and the real API are never used by `pnpm test:e2e`. To see live data, run `pnpm dev` and open Discover, Research and Portfolio.
- **Negative cases.** No key (unconfigured), 429 (limited), 5xx or network failure (unavailable), malformed payload (invalid), missing days, stale prices and unpriced tokens must each show an explicit state and never invented numbers.

## Fixtures and release evidence

Record fixture ID, synthetic or recorded origin, capture date, observed slot or session, unit schema, redaction, redistribution permission, expected result and independent derivation. Only sanitized data may enter version control. Use disposable databases and fixed clocks. Run offline checks without outbound traffic.

Classify proof as offline fixture, recorded replay, local integration, browser, live read-only or authorized live execution. Track each separately. Require chain signature status and reconciled raw movements for any actual settlement claim. A devnet smoke check cannot prove a mainnet route. Store sensitive wallet evidence privately.

Release handoff lists enabled and disabled flows, environment, date, revision, exact commands, pass/fail/skip counts, unresolved defects, recovery path and artifact locations. Every gap references its FT ID and affected user story.

### CP-23 release gates (T08)

Results and the release matrix are in [RELEASE](RELEASE.md). Run from the release commit, with the dev app stopped when the browser suite runs (port 3000 free).

- `bash scripts/release-rehearsal.sh` (`pnpm release:rehearse`, `--quick` skips integration, browser and container stages). Clones committed HEAD to `/tmp/fathom-clean`, installs with the frozen lockfile, lints, type checks, runs unit tests and a production build with no configuration, migrates a brand-new database, then copies `.env.local` for integration, the browser suite, an image build and an image boot on the compose network. Needs the compose database running.
- `pnpm build` then `bash scripts/release-drill.sh` (`pnpm release:drill`). Runs the production server in a loopback-only network namespace (`unshare -rn`) with provider keys blank and the database unreachable. Sweeps 30 API routes and 8 pages and asserts no 500, no leak, bounded time, devnet-only and paper-only refusals, and explicit unavailable states.
- `node scripts/release-scan.mjs --history` (`pnpm release:scan`) after a production build. Exit 0 clean, 1 found, 2 no build. Checks configured secret values by name only (never printed), credential-shaped strings, server-only modules, source maps, `NEXT_PUBLIC_` variables, tracked env files, tracked files and every commit. Prove it fails by planting a value in `.next/static` and removing it. A dev server overwrites `.next`, so scan a production build.
- `bash scripts/backup-restore-check.sh` (`pnpm db:restore-check`). Streams `pg_dump` into a scratch database and compares per-table counts. Prints names and counts only.
- Accessibility: `apps/web/e2e/a11y.spec.ts` runs in the normal browser suite on desktop and mobile. It reports serious and critical WCAG 2 A and AA findings only. Add a manual screen reader and keyboard pass before a public release.
- Demo: `pnpm dev`, then `node scripts/capture-screenshots.mjs` (live keys, stand-in wallets that cannot sign). Restore the images with `git checkout docs/assets` unless they should change.

### CP-03a · SOL aggregate

Run pnpm --filter @fathom/markets test:unit. The integration between the market adapter and observation contract uses synthetic Response objects and a fixed UTC clock. It cannot access the network. Separately verify an entitled SOL/USD read with a timestamp before labeling any view live. Record source age and pass/fail only.

CP-03b manual check from root in Node 24 with eligible credentials: node --env-file=.env.local scripts/probe-sol.mjs. Exit 2 indicates unsupported configuration, 1 indicates no fresh result and 0 indicates a fresh SOL aggregate. Never run automatically.

CP-04 · pnpm --filter @fathom/web test:unit then pnpm build and CI=1 pnpm --filter @fathom/web exec playwright test e2e/discover.spec.ts. Automated quote tests intercept the endpoint. For a separate authorized live read start the production app and select Check SOL/USD in Discover. Verify the timestamped snapshot appears separately from the sample and no wallet is requested.

CP-07 · pnpm --filter @fathom/solana test:unit covers duplicate and conflicting accounts, both programs, cluster rejection and bigint precision. CI=1 pnpm --filter @fathom/web exec playwright test e2e/wallet.spec.ts injects a Wallet Standard provider and intercepts POST /api/balances. Separately start node_modules/.bin/next start -H 127.0.0.1 -p 3119 from apps/web. POST JSON with a random 32-byte base58 owner and network devnet, mainnet and invalid to /api/balances. Expect 200 with same owner, no tokens and zero SOL for unused addresses, then 400. No signatures or private keys.

CP-08 · pnpm test:integration uses a separate fathom_test database on the Docker PostgreSQL service. Replay an unknown transfer and fee, close the DB, reopen, reject conflicting history, retry with an overlapping page, compare exact base units and verify network and owner separation. No network access or user history.

CP-09 to CP-11 · Use the synthetic SOL and cash account. Its $550 deposits plus $40 unrealized gain less $1 fee yield $589. Portfolio and Simulator each show $559.80 after a 10% SOL drop without buying, versus $549.70 with a $100 purchase and $0.10 fee. The paper ledger starts independently at $1,000. One unit at the next $128 tick plus 0.2% slippage and a 0.1% fee followed by a $125 mark yields a displayed loss of $3.38. Replay the stored actions after reload and assert zero external or trading requests, permitting only the same-origin paper persistence endpoint. Run CI=1 pnpm --filter @fathom/web exec playwright test e2e/portfolio.spec.ts e2e/risk.spec.ts e2e/paper.spec.ts after building. These fixtures prove arithmetic and UI behavior only.

DB-01 · Run pnpm db:up, pnpm test:integration, pnpm build and CI=1 pnpm test:e2e in order. The browser runner always starts a separate process pointed at fathom_test. Keep port 3000 free. The simulator tests pre-seed a legacy action list, check server-backed replay after reload, verify that unrelated storage survives and verify cleanup is deferred on HTTP 503. Check database persistence by comparing the ordered paper rows in fathom_test before and after docker compose --env-file .env.local restart db and docker compose --env-file .env.local up -d --wait db. Avoid recording session IDs.

CP-12a · Run node --env-file=.env.local packages/execution/probe-review.mjs PUBLIC_ADDRESS with a devnet public key. The probe verifies genesis and only simulates a freshly built, byte-checked unsigned memo with signature verification disabled. It cannot test a real swap or approval. GET /api/quote?asset=SOL&amount=0.01 and /api/quote?asset=USDC&amount=1 on the production server should return a positive minimum. Jupiter requests omit taker. Keep browser tests intercepted.

CP-13a / CP-14a · pnpm test:integration exercises synthetic approvals and overlapping fills in fathom_test. Race three identical submissions, inject a timeout, reopen the store and look up the original synthetic signature. The relay count must remain one. pnpm --filter @fathom/portfolio exec vitest run settlement.test.ts checks both swap directions, unmatched snapshots and failure fees. These tests cannot authorize real trading.

CP-12b · Historical read-only inspection used a disposable public address against intercepted `/api/inspect`. Under D14, inspection and execution development target devnet only (`SOLANA_RPC_URL`, devnet genesis). No permission to sign follows from a successful simulation. Automated tests use synthetic payloads and intercept `/api/inspect`. A successful mainnet quote cannot prove a devnet swap.

CP-14b · Open Portfolio, select Devnet, look up a public address and request the latest finalized transaction. Compare the owner index, pre/post SOL and fee payer against the linked cluster-specific Explorer transaction. Change networks to check receipt removal. The latest native delta is not evidence of a particular order fill.

## Tracker verification · CP-15a

Unit: `packages/execution/tracker.test.ts` uses the real NVDAx jsonParsed shape. Browser: the Research spec intercepts `/api/research/tracker` (a default stub for every test, plus ready, unavailable and 429 cases). Live read-only: open `/research` (or GET `/api/research/tracker`) with `COINGECKO_API_KEY`, `HELIUS_API_KEY` (mainnet read) and `JUPITER_API_KEY` set. Expect verified, issuer warning, both routes passing and execution unavailable. Remove a key to see incomplete or unavailable states. Nothing is signed. No devnet tracker market exists, so a tracker fill is NOT APPLICABLE.

## Perpetual market state · CP-16a

Unit: `packages/markets/phoenix.test.ts` replays `fixtures/phoenix-nvda.json` (captured from the public API) through an injected transport, so it never uses the network. It covers units, the funding sign, depth walking, stale and gap health, comparison withholding and each failure mode. Browser: the Research spec stubs `/api/research/perp` for every test and adds ready, feed-gap and venue-failure cases. Live read-only: open `/research` or GET `/api/research/perp` (no key needed for Phoenix, `FMP_API_KEY` adds the share reference). Refresh the fixture by capturing the same endpoints at one instant, because a mark slot far from the book slot is a gap by design.

## Paper perpetual simulation · CP-17a

Unit: `packages/portfolio/perp.test.ts` includes the venue parity replay, so a change to the margin arithmetic must keep matching the recorded venue liquidation prices and totals. Refresh the fixture with a new anonymous capture of a public trader state and the market specs if Phoenix changes its risk factors. Browser: the Research spec stubs `/api/simulate/perp`. Live read-only: open `/research` and press Simulate, or POST to `/api/simulate/perp` while the US session is open and closed to compare book depth.

## Alerts · CP-21a

Unit: `packages/portfolio/alerts.test.ts` (rules, crossing, cooldown, consent, persisted shape) and `apps/web/lib/alert-readings.test.ts`. Browser: `apps/web/e2e/alerts.spec.ts` stubs `/api/sol` and `/api/research/perp` with mutable values, clicks "Check now" to move time forward deterministically, and records every `/api/` request to prove no rule data leaves the browser. Manual: open `/alerts` against the live feeds, add a rule just beyond the current reading and wait for the minute check. Not covered: push, background checks and server storage (CP-21b).

## Wallet sign-in and server alerts · CP-21b

Unit: `packages/solana/auth.test.ts`, `apps/web/lib/session.test.ts`, `apps/web/lib/alert-run.test.ts`. Integration (`pnpm test:integration`, local Docker Postgres, now also runs `accounts.integration.test.ts` and `apps/web/lib/alert-run.integration.test.ts`). Browser: `apps/web/e2e/alerts-account.spec.ts` with `e2e/mock-wallet.ts`, a wallet-standard stand-in whose key lives in the test process, so the server checks a genuine signature while the extension itself is not exercised. The signed-in check route is answered from the stored account state because the server's own readings would reach live providers. Live pass: start the production build with a throwaway `ALERTS_TICK_TOKEN`, sign in with a generated key, seed a rule that will cross, run `pnpm alerts:worker -- --once`, then delete the rule and log out. Real wallet extension: in the owner pass below, also open `/alerts`, press the wallet's sign-in button, confirm the extension shows the Fathom text with the "does not authorize any transaction" sentence and a short expiry, approve, and confirm an alert survives a reload and a sign out and in. Reject the prompt once and confirm the page stays in browser mode.

## Browser push for alerts · CP-21c

Unit: `apps/web/lib/push.test.ts` (payloads, endpoint validation, delivery, cleanup), `push-sender.test.ts` (config, send options) and `push-sw.test.ts` (runs `public/sw.js` against a fake `self`). Integration: the push subscription test in `accounts.integration.test.ts` and the notify cases in `alert-run.integration.test.ts`. Browser: `apps/web/e2e/alerts-push.spec.ts`. The test server generates throwaway VAPID keys. `PushManager.subscribe` and `Notification.requestPermission` are replaced by stand-ins, and nothing in the suite contacts a push service, so a real delivery is never proven by it.

Real browser pass (owner run, needs `VAPID_SUBJECT` set in `.env.local` to a contact you control, then restart `pnpm dev` or `pnpm start`, on `http://localhost` which browsers treat as secure): sign in on `/alerts`, press Turn on notifications and accept the browser prompt, press Send a test and confirm a notification arrives with the generic test text. Add a SOL alert that is about to cross (or one that will cross with the next reading), run `pnpm alerts:worker` and confirm a notification arrives saying only that an alert crossed. Tick "Show the alert text", cross another alert and confirm the text now appears. Click the notification and confirm it opens or focuses `/alerts`. Then turn notifications off, or block them in the browser's site settings, press Send a test and confirm nothing arrives, and that the next test or alert removes the stale subscription. Record browser, OS and what the lock screen showed. Never paste the private key anywhere.

## Versioned reports · CP-22a

Unit: `packages/portfolio/report.test.ts` (claims, freshness, verifier, hash, versions, diff, public copy, Markdown) and `apps/web/lib/report-evidence.test.ts`. Browser: `apps/web/e2e/reports.spec.ts` answers the three read endpoints with fixed stand-ins, so it proves the page and the checks, not the providers. Live read-only: start the production build with the real `.env.local`, open `/reports`, press Build and confirm each number in the claims matches its evidence entry and its source and time. Never commit a downloaded report from a private session.

## Evidence-checked summaries · CP-22b

Unit: `packages/portfolio/summary.test.ts` (the acceptance rule with adversarial outputs), `apps/web/lib/gemini.test.ts` (request shape, key placement, failure categories) and `summary-request.test.ts`. Browser: `apps/web/e2e/reports-summary.spec.ts` runs the real route against a loopback Gemini stand-in started by `scripts/test-server.mjs`, which also replaces `GOOGLE_API_KEY`, so no test reaches the provider. Live: start the production build with the real `.env.local`, open `/reports`, build a report, press Write a summary and confirm each number matches its evidence. When changing the model, run a few calls first (a 503 "high demand" or a 404 for new keys has happened) and note the latency. Never paste the key into a prompt, report or screenshot.

## Phoenix account health · CP-16b

Unit: `packages/markets/phoenix-account.test.ts` replays `fixtures/phoenix-trader.json`, synthetic values in the live response shape, through an injected transport. Browser: the wallet spec stubs `/api/phoenix/account` and checks the request is only made after the button press. Live read-only: on Portfolio choose Mainnet, look up an address that holds a Phoenix account and press Check Phoenix account (a market maker or the owner's own account both work). Never commit a real account's response.

## Real wallet extension pass · CP-13 (owner run)

Needs the owner's browser and wallet. The agent cannot run it and must never ask for a seed phrase or private key. Agree these terms before starting, as the custody rules require.

| Term | Proposed value |
|---|---|
| Wallet | The owner's own devnet account in Phantom, Solflare or Backpack. Switch the extension to devnet first (Phantom: Settings, Developer Settings, Testnet Mode, Solana Devnet). |
| Asset and size | Sell 0.01 SOL for devUSDC, then buy back with 0.1 devUSDC. A sell creates the devUSDC token account, so run it first. |
| Funding | At least 0.05 SOL on devnet (spend, fee and about 0.00075 SOL token account rent). Devnet SOL has no value. |
| Fee cap | 1,000,000 lamports total network fee per transaction. The app refuses a review above it. |
| Recovery | Nothing to unwind. A failed transaction leaves balances unchanged, and a successful one can be reversed with the buy. Rent for the token account stays locked and can be reclaimed by closing the account. |

Steps: run `pnpm dev`, open `http://localhost:3000/trade` in the browser that holds the extension, then (1) press Connect with the extension's own button and confirm the name and logo are the extension's. (2) Get quote, Rehearse unsigned review and check the simulated wallet change matches what you intended. (3) Approve once. The extension shows its own prompt, so compare the SOL amount and the recipient program set with the review and cancel if they differ. (4) After confirmation use Check fill on-chain and open Portfolio on devnet to see the ledger rows. (5) Repeat in the Buy SOL tab with 0.1 devUSDC. Also try rejecting a prompt once and confirm the app reports a canceled approval and relays nothing.

Evidence to record in PROGRESS: wallet name, both signatures, the ledger rows, whether the extension's prompt text matched the review and what the extension displayed for fees. A mocked wallet cannot stand in for this result.

## Devnet boundary · FT-11/12

Run `pnpm --filter @fathom/execution exec vitest run approval.test.ts` and `pnpm test:integration` after database setup. Disposable in-memory keys exercise signature verification. Matching mainnet contexts must fail. In PostgreSQL verify no attempted order and zero relay calls. Fixture callbacks never contact RPC.

For a separate network check, run `node --env-file=.env.local packages/execution/probe-review.mjs <devnet-public-address>` with a funded test address. Expect an unsigned memo simulation only. Keep T05 open for actual devnet swap effects, authorized submission, recovery and reconciliation. Do not substitute indicative Jupiter quotes for this evidence.

## Demo showcase cut + CP-12c

Trade review: get an indicative Jupiter quote on `/trade`, confirm Portfolio impact updates, enter a devnet public address and POST `/api/rehearse` (or click Rehearse unsigned review). For SOL expect kind `fathom-devnet-orca-swap-v1` with a pool estimate, a minimum, the simulated wallet lamport delta (spend, fee and any token account rent) and the devUSDC to receive. After a successful SOL simulation, `signingEnabled` is true and unsigned wire bytes are returned. Connect a Wallet Standard account that matches the rehearsed address on `solana:devnet`, approve with `solana:signTransaction` (must not mutate bytes), then POST `/api/approve` once. The server verifies the signature, claims the attempt row, relays once, and supports recover-by-signature. After submission use Check fill on-chain (POST `/api/reconcile` with `route: "orca"` and the reviewed minimum) and open Portfolio on devnet to see the ledger. Browser tests intercept `/api/quote`, `/api/rehearse`, `/api/approve`, `/api/reconcile` and `/api/ledger`. Live read-only: `node packages/execution/probe-orca.mjs <funded-devnet-address> 0.01` (add `0.2 buy` to probe the devUSDC to SOL side). Live funded (with the owner's authorization for wallet, size and fee cap): `node packages/execution/devnet-smoke.mjs --keypair <keypair-file> --spend 0.01` with the app running, or `--side buy --spend 0.1` to spend devUSDC (ceiling 1) for SOL. The wallet pays spend, fee and, once, devUSDC token account rent. devUSDC is Orca's devnet test token and the pool is shared test liquidity.
