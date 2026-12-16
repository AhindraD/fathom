# Fathom · Release readiness and handoff (CP-23)

Dated 16 December 2026 (Asia/Calcutta). Covers FT-17 and every enabled capability. Proof classes follow [TESTING](TESTING.md). Open owner actions are in [BLOCKERS](BLOCKERS.md).

## Verdict

**Ready for a devnet-only research, paper and rehearsal release of exactly the enabled scope below. Not ready for, and not offering, mainnet execution, perpetual trading, tracker trading or basket trading.** Three proofs are NOT RUN and need the owner (real wallet extension, real push, HTTPS on a deployed host). They are listed as conditions, not hidden.

Deployment, pushes and publication stay separate owner decisions. Nothing has been pushed or deployed.

## Handoff record

| Item | Value |
|---|---|
| Rehearsed revision | `87e1725` (a clean clone of committed HEAD, no untracked files, no `.env.local` until the configuration stages). Later commits change documents only |
| Date | 16 December 2026 |
| Host | WSL Ubuntu 24.04, Node 24.23.0, pnpm 12.26.0, Docker PostgreSQL 17 (alpine), Playwright 1.66 (chromium and Pixel 7) |
| Modes proven | Offline fixture, local integration, browser (hermetic), loopback-only outage drill, live read-only (CoinGecko, Phoenix, Gemini), live devnet with a key-file signer (earlier checkpoints) |
| Not proven | See "Not run" below |
| Artifacts | Scripts in `scripts/`, screenshots in `docs/assets/`, per-checkpoint evidence in [PROGRESS](PROGRESS.md). Rehearsal logs are written to `/tmp/fathom-clean.log.*` and are not kept |

## Exact commands and results

| Gate | Command | Result |
|---|---|---|
| Clean clone rehearsal | `bash scripts/release-rehearsal.sh` (add `--quick` to skip integration, browser and container stages, `pnpm release:rehearse`) | PASS 10 of 10 stages: install `--frozen-lockfile`, lint, typecheck, unit, production build with no configuration, migrate a brand-new database (8 tables plus the migration table), integration, browser suite, image build, image boot (`/`, `/alerts`, `/discover`, `/api/sol` answer) |
| Unit | `pnpm test:unit` | PASS 302 (contracts 9, portfolio 94, markets 61, solana 15, execution 48, web 75) |
| Integration | `pnpm test:integration` | PASS 16 |
| Browser | `pnpm build` then `CI=1 pnpm test:e2e` (port 3000 free) | PASS 162 on chromium and mobile, 0 flaky in the final run |
| Accessibility | `apps/web/e2e/a11y.spec.ts` (axe, WCAG 2 A, AA and 2.1 A, AA, serious and critical) | PASS 20 (8 pages, a built report with a summary, and landmarks, one heading and keyboard focus, each on desktop and mobile) |
| Bundle and secret review | `node scripts/release-scan.mjs --history` (`pnpm release:scan`) | PASS: 57 bundle files, 1.3 MiB, 11 configured secrets checked by name only, 0 found in the bundle, tracked files or 107 commits of history. No source maps, no `NEXT_PUBLIC_` variables, no server-only modules in the bundle. The scanner was proven to fail when a value is planted |
| Backup and restore | `bash scripts/backup-restore-check.sh` (`pnpm db:restore-check`) | PASS: 9 tables and 19 rows restored equal to the original, counts only |
| Outage and exposure drill | `bash scripts/release-drill.sh` (`pnpm release:drill`), after `pnpm build` | PASS 23 of 23 inside a loopback-only network namespace |
| Demo reproduction | `pnpm dev` then `node scripts/capture-screenshots.mjs` | PASS: 13 screenshots regenerated from live data with stand-in wallets that cannot sign. Images were not committed to avoid churn |
| Lint, typecheck | `pnpm lint`, `pnpm typecheck` | PASS |

**Counts.** Pass 302 unit + 16 integration + 162 browser + 23 drill + 10 rehearsal stages + restore + scan. Fail 0. Skip 0. NOT RUN is listed below.

### What the outage drill proves

Providers, the Solana RPC and the database are all unreachable (a network namespace with only loopback), and Helius, Jupiter, FMP, alerts tick token and the push contact are blank. Then:

- 30 API routes answered GET, an empty POST and a crafted POST with no 500, no stack trace, no secret or connection string, no provider error text, and every answer inside 5 seconds.
- `/api/approve` refuses a crafted devnet body, a mainnet body and a body claiming to come from paper trading. `/api/rehearse` never reports signing enabled. `/api/quote` returns no quote. `/api/paper` cannot sign or submit.
- `/api/alerts/tick` and `/api/push/key` answer 503. `/api/reports/summary` answers 502 and returns no text.
- Eight pages load without an application error, an uncaught page error or "NaN", "undefined" or "[object Object]" text, and Discover, Research and Reports state what is unavailable.

## Release matrix

| Capability | State in this release | Proof mode | Off switch (blank means off) | FT / US |
|---|---|---|---|---|
| Discover: heatmap, history, trending pools | Enabled | Browser (hermetic), live read-only CoinGecko | `COINGECKO_API_KEY` blank: every price view says it is unavailable | FT-03, FT-04 / US-01, US-13 |
| Research: SOL aggregate, NVDA comparison | Enabled. Comparison withheld without the share reference | Browser, live read-only | `FMP_API_KEY` blank withholds the share reference | FT-05 / US-02 |
| Research: perp market state, tracker verification | Enabled, read-only | Browser, live read-only (mainnet Phoenix read and Solana RPC read) | `SOLANA_RPC_URL`, `HELIUS_API_KEY` blank | FT-05, FT-13 / US-02, US-09 |
| Portfolio: public lookup, wallet connect, ledger | Enabled, read-only | Browser with stand-in wallets, local integration, live read-only | RPC blank: balances unavailable | FT-06, FT-07, FT-08 / US-03, US-04 |
| Risk scenarios, paper replay, paper perp simulator | Enabled, no money | Offline fixture, browser | None needed, paper paths cannot reach signing (drill) | FT-09, FT-10, FT-13 / US-05, US-06, US-09 |
| Devnet swap review, approval, relay, settlement | Enabled on **devnet only** | Local integration, browser with a stand-in wallet, live devnet with a key-file signer | RPC and database blank: review, approval and relay unavailable | FT-11, FT-12 / US-07, US-08 |
| Alerts: browser, wallet-signed server, worker | Enabled | Browser with a stand-in wallet, local integration | `ALERTS_TICK_TOKEN` blank disables the worker endpoint, database down disables sessions | FT-15 / US-11 |
| Browser push for alerts | Enabled when configured, off by default | Browser with a stand-in PushManager | `VAPID_SUBJECT` blank | FT-15 / US-11 |
| Reports and Gemini summaries | Enabled. Summary shown only when it passes the evidence check | Unit, browser, live Gemini run | `GOOGLE_API_KEY` blank removes the summary panel | FT-16 / US-12 |
| Mainnet execution | **Disabled**, no code path. Approval refuses mainnet and paper claims | Drill, unit | Not applicable | FT-12 (D14) |
| Phoenix perp trading, exit and withdrawal (CP-17b, CP-18) | **Not built** | None | Not applicable | FT-13 / US-09 |
| Tracker execution (CP-15b) | **Not built**, research only | None | Not applicable | FT-05 / US-02 |
| Fund overlap and baskets (CP-19, CP-20) | **Not built** | None | Not applicable | FT-14 / US-10 |

## Not run

| Item | Why | Needs | FT / US |
|---|---|---|---|
| Real wallet extension (Phantom, Solflare, Backpack) prompt text and signing | A stand-in wallet cannot prove extension behavior | Owner, runbook in TESTING, [B1](BLOCKERS.md) | FT-12 / US-07 |
| Real push delivery to a real browser, lock screen, iOS | Needs `VAPID_SUBJECT`, a browser grant and a vendor push service | Owner, [B2](BLOCKERS.md) | FT-15 / US-11 |
| Secure cookie and HTTPS on a deployed host, more than one app instance | Only loopback and compose were exercised. The rate limits and the summary daily cap are kept per process | A deployment decision | FT-17 / US-13 |
| Screen reader pass and manual keyboard audit | Axe finds only machine-detectable WCAG failures | A person with a screen reader | FT-17 / US-13 |
| Provider licence and attribution review for production use | Terms of CoinGecko, FMP, Phoenix and Google were not reviewed by the agent | Owner | FT-17 |
| Hostile prompt against the real Gemini model | The output check protects the user, the model was not attacked | Optional | FT-16 / US-12 |

## Unresolved defects and limits

| ID | Finding | Severity | FT / US |
|---|---|---|---|
| L1 | The "Data provided by CoinGecko" link is on Discover only. Other screens name the source in text without a link, and the landing footer has none | Low. Decide before public release | FT-17 / US-01 |
| L2 | One flaky run of the "unsigned devnet rehearsal" browser case on the first cold run of the first rehearsal. 0 failures in 96 repeated runs and in both later full runs | Low, unreproduced | FT-11 / US-07 |
| L3 | Outside regular trading hours the share reference is older than 15 minutes, so the report replaces the tracker comparison with a tracker-only claim | Known design limit | FT-05, FT-16 / US-02, US-12 |
| L4 | Report versions and alerts without a wallet session live in the browser (`localStorage`) and are lost with the browser data | Known design limit | FT-15, FT-16 / US-11, US-12 |
| L5 | The advice-wording filter for summaries is a word list, not a proof against every kind of advice | Known design limit | FT-16 / US-12 |
| L6 | Jupiter quotes are indicative only and Jupiter has no devnet DEX, so the executable swap is the pinned Orca pool | Known design limit (D18) | FT-11 / US-07 |

Defects found and fixed during this checkpoint: contrast failures on every page and one link-name mismatch reported by the accessibility scan (muted text colour, the brand tag on its tinted background, the heatmap tile text, a note on a tinted panel, and a footer link whose label differed from its visible text), and a demo capture script that timed out on a cold development compile.

## Privacy and data handling

- Public research keeps nothing about the visitor.
- Alerts, report versions and paper actions are stored in the browser. After wallet sign-in the alert rules, inbox, sign-in session and push subscription keyed by the wallet address are stored in the app's database, together with the ledger and the paper simulator's saved actions. Push subscriptions hold a vendor endpoint, treat the database dump as private.
- The optional summary sends only the public copy of the report to Google Gemini, never a wallet or balance.
- No seed or private key is ever requested or stored. The wallet sign-in message states it authorizes no transaction.
- The browser bundle and git history were scanned and hold no configured secret value.

## Exposure switches

Every capability depends on its own environment value in the root `.env.local` (never `NEXT_PUBLIC_`). Blank means that capability answers unavailable and the rest keeps working (proved by the drill for all of them at once). A configured key never authorizes spending: execution has no mainnet path, approval is devnet-only, and the relay needs a wallet signature over the exact transaction.

## Rollback and recovery

1. **Before releasing.** `docker compose --env-file .env.local exec -T db pg_dump -U fathom --no-owner --no-privileges fathom > fathom-backup.sql`. Keep it private, it holds wallet addresses and push endpoints. Never commit it. Note the current revision (`git rev-parse HEAD`) and keep the previous image tag.
2. **Roll the app back.** `git checkout <previous revision>` (or `git revert` the release commits), then `docker compose --env-file .env.local --profile app up -d --build`. The image is rebuilt from the tree, secrets stay in `.env.local` and are not baked in.
3. **Roll the data back.** The four migrations so far only create tables and indexes (no drops or alters), so an older app ignores newer tables. Check the new migrations before a later rollback. To restore a backup: `docker compose --env-file .env.local --profile app stop app`, drop and recreate the `fathom` database, pipe the file into `psql`, then start the app. `scripts/backup-restore-check.sh` proves the dump and restore path on a scratch database without touching the live one.
4. **Stop one capability.** Blank its environment value and restart the app (table above). Stop the background alerts worker by stopping `pnpm alerts:worker`. Revoke every sign-in with `DELETE FROM auth_session_v1`. Rotate push keys with `node scripts/vapid-keys.mjs` and clear `push_subscription_v1`.
5. **Funds.** In this scope the app holds no custody and signs nothing. Devnet transactions are relayed only after the user's wallet approves the exact bytes. There is no position to close and no withdrawal to preserve. If mainnet or perp trading is ever enabled, this section must be rewritten first.

## Sign-off checklist for the owner

1. Run the real wallet pass (B1) and the real push pass (B2) or accept them as NOT RUN.
2. Decide L1 (attribution) and review provider terms.
3. For a deployed host: HTTPS, one instance or a shared store for the rate limits, then repeat the drill and the scan against that build.
4. Run `bash scripts/release-rehearsal.sh` from the release commit.
