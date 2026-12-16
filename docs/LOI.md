# Fathom · Letter of intent and implementation order

**Current scope · 16 December 2026.** Execution development targets Solana devnet only. Mainnet stays research-only. Unsigned inspection and execution development use devnet. No mainnet funding or execution proof is required. CP-13c allows wallet approval and a single devnet relay for the SOL→sink rehearsal after a successful simulation; mainnet signing stays off.

**Investment made easy to execute and easy to understand.**

A first-time investor should be able to explore a market without a wallet, understand what an instrument represents, compare possible outcomes and see the effect on their own holdings before signing. An experienced user should be able to inspect the series, assumptions, execution terms and resulting ledger behind the same explanation.

The central test is continuity. Start at a market heatmap, select an asset, compare instruments, simulate an amount, inspect the change in risk, review a transaction and revisit the same research from the resulting holding. A person who chooses no trade can still save a scenario or alert.

### Delivery boundaries

- **Research preview** covers public analytics, read-only portfolio and clearly isolated simulation. Product screens read live CoinGecko data (and FMP for the NVDA share reference) and show an explicit unavailable state instead of sample data (D17). Fixtures exist only inside automated tests.
- **Devnet spot rehearsal** adds explicit wallet review, execution and reconciled outcomes for eligible instruments. Enable each mint and direction separately.
- **Advanced markets** add verified tokenized equities, derivatives, baskets and portfolio analysis as each dependency clears. Keep unavailable capabilities visible with an explanation.
- No automatic trading authority, custody service, custom exchange, invented returns or unsupported investment recommendation. Automated orders with separate custody require a recorded scope decision.

## List of implementation checkpoints

Each row is a parent gate. Execute one small child at a time. First complete the leftmost outcome, demonstrate it, then move to the next. Record evidence in [progress](PROGRESS.md). IDs refer to [specs](SPECS.md) and [stories](USER_STORIES.md).

| CP | Requires | Deliver in order | Acceptance proof | FT / US |
|---|---|---|---|---|
| 00 | Implementation request | Inventory host and repo, check credentials by name only, select compatible pins, define offline test scope | Version record, dependency rationale, ignore check and explicit missing services | 01 / 01 |
| 01 | 00 | Workspace, lint and type checks, test runner, app shell and marketing landing with fixture-only demos | Frozen install, unit test, production build and browser smoke (desktop/mobile, keyboard, reduced-motion WebGL still frame) from clean setup | 01,17 / 01,13 |
| 02 | 01 | Instrument identity, units, observation contract, deterministic fixtures | SOL and wrapped SOL distinct, NVDA variants distinct, duplicate symbols rejected | 02 / 02 |
| 03 | 02 | CoinGecko adapter, cache, quotas, degraded states | Replay success, 429 and gaps. Record independent read-only probe before live label | 03 / 01 |
| 04 | 03 | Discovery table, heatmap, asset chart and evidence drawer; isolate the on-demand SOL quote. Live CoinGecko heatmap, onchain trending pools and chart (CG-1..6, D17 supersedes D09/D10) | Keyboard and mobile drill-down preserves range and source; table, heatmap and chart come from one CoinGecko read and agree, external quotes remain separate | 04 / 01 |
| 05 | 02 | Issuer registry, scaling history, licensed reference session join | Split, closed Friday, Monday reopening and missing reference fixtures | 05 / 02 |
| 06 | 04, 05 | Instrument comparison, After Hours and market research views | Distinct marks, stale-close label, sample count and disabled unsupported routes | 04,05 / 02 |
| 07 | 02 | Public address lookup, RPC balances, wallet connect and account changes | Both token programs, wrong cluster, disconnect and account isolation | 06 / 03 |
| 08 | 07 | Ledger persistence, paginated history, reconciliation | Duplicate page, restart, external deposit and unknown lot tests | 07 / 04 |
| 09 | 04, 08 | Portfolio overview, returns, allocation and holding research | Reconcile a reference portfolio and reopen the same chart context | 08 / 04 |
| 10 | 09 | Exposure, shocks, risk explanations and no-change comparison | Hand-calculated case, missing inputs, identical outputs across views | 09 / 05 |
| 11 | 10 | Virtual balances, paper fill, cost model and replay | No signing calls, adverse path and reload parity | 10 / 06 |
| 12 | 11 | Separate market quotes from devnet test assets, validate unsigned transaction, review screen | Reject changed wallet, expired quote and unexpected transfer | 11 / 07 |
| 13 | 12 | Wallet approval, relay, pending and failure recovery | Controlled tests prove no double submission. Separate authorized devnet smoke test | 12 / 07 |
| 14 | 13 | Match finalized devnet deltas, receipt and refreshed portfolio | Buy and sell evidence, fees and unknown-status recovery | 12 / 08 |
| 15 | 06, 14 | Verify each eligible tracker, bidirectional routes and scaled fills | Per-mint release evidence and explicit unavailable states | 05,12 / 02,08 |
| 16 | 04, 07 | Phoenix market state, funding and read-only account health | Compare venue marks, units and account equity, test feed gap | 13 / 09 |
| 17 | 11, 16 | Perp simulation, margin parity, cancel, exit and withdrawal rehearsal | Partial fill, funding and cross-margin scenarios match venue rules | 13 / 09 |
| 18 | 14, 17 | Gated collateral flow, approved devnet entry and reduce-only exit | Demonstrate full lifecycle with authorized evidence and incident controls | 13 / 09 |
| 19 | 09, 10 | Dated fund look-through, overlap, basket preview | No duplicate exposure, residual weight shown | 14 / 10 |
| 20 | 14, 19 | Individual basket order reviews, partial completion, retry | Failure on second leg never duplicates first | 14 / 10 |
| 21 | 04, 10 | Saved watchlist, thresholds, inbox and optional push | Duplicate suppression, revoked permission, privacy | 15 / 11 |
| 22 | 06, 10 | Versioned reports, source verification, optional AI summaries | Reject unsupported claims and private public exports | 16 / 12 |
| 23 | Selected release gates | Clean rehearsal, accessibility, outage drills, secret review, handoff | Publish readiness matrix for exactly the enabled scope | 17 / 13 |

CP-23 repeats for each release. Research preview needs CP-00 through CP-11 for the complete comparison experience. A SOL-only preview may exclude CP-05/06 if explicitly labeled. Devnet rehearsal adds CP-12 through CP-14. All additional features require their own rows. Track external dependencies as separate proofs so that offline progress remains visible.
