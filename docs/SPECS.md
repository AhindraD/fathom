# Fathom · Functional and technical specifications

Scope follows [LOI](LOI.md). Provider endpoints and source links live in the [implementation plan](../FATHOM_IMPLEMENTATION_PLAN.md). These are acceptance requirements, not claims of working software.

## Requirements

| ID | Contract | Failure behavior |
|---|---|---|
| FT-01 | Explicit Explore, Paper and Live modes. Server enforces allowed actions and validates configuration per capability. | Missing credentials disable only dependent features. No accidental live fallback. |
| FT-02 | Map an economic asset to separately identified instruments using issuer, chain, mint or contract and effective dates. | Ambiguous matches can be inspected but cannot be traded. |
| FT-03 | Normalize prices, liquidity, derivatives and bars. Store source, session, observed/received times, coverage and units. | Bound retries and flag stale, delayed, missing or contradictory inputs. |
| FT-04 | Overview, Discover, Markets and Research share filters and chart data. Offer table, heatmap, candles, trends, volume and optional indicators. | Preserve gaps. Display insufficient samples rather than zero-valued indicators. |
| FT-05 | Compare underlying share, tracker, executable quote and perpetual. Normalize currency, multiplier and trading session. | Without verified reference and units, suppress premium and explain why. |
| FT-06 | Public address lookup and private wallet sessions are distinct. Aggregate native SOL and both token programs without duplicate accounts. | Invalidate account-dependent views and intents on account or network change. |
| FT-07 | Record immutable economic events and finality. Reconcile raw balances, collateral, transfers, fees and funding. | Missing history produces partial coverage. Unknown cost basis remains unknown. |
| FT-08 | Present value, realized and unrealized P&L, drawdowns, allocations, benchmarks and cash-flow-adjusted returns. | Do not count deposits as gains or gross notional as portfolio value. |
| FT-09 | Compare baseline and candidate holdings under identical timestamped shocks. Explain impact, uncertainty, costs and threshold breaches. | Suppress unsupported metrics and never turn a descriptive indicator into a prediction. |
| FT-10 | Paper ledger supports delayed fills, fees, slippage, insufficient funds and historical replay. | Reject future information and every attempt to sign or relay a paper intent. |
| FT-11 | Keep Jupiter quotes indicative and unsigned. Execution review, simulation and approval target Solana devnet only. Show raw route effects, exact spend, minimum received, impact, fees, expiry and portfolio delta before approval. | Block unexpected instructions, destinations, approvals, stale quotes, unsupported assets and non-devnet execution. |
| FT-12 | Require devnet at approval and relay even when both network labels match. Bind approval to the exact wallet and transaction. Reject other networks before persistence. Offline attempt fixtures use simulated delivery only. Track signature and reconcile finalized deltas against the ledger. | Unknown outcome requires lookup before replacement. Canceled orders never auto-retry. |
| FT-13 | Distinguish mark, oracle, index and fill price. Compute health using venue account rules. Prove exit and withdrawal before enabling entry. | Block new exposure when state is stale. Preserve eligible risk-reducing paths. |
| FT-14 | Expand funds using effective weights and show residual coverage. Validate basket legs and minimums independently. | Preserve filled legs on partial failure. Requote outstanding legs only. |
| FT-15 | Store private watchlists and threshold rules per owner. Trigger on crossing, deduplicate and respect opt-out. | No sensitive push body by default. |
| FT-16 | Reports and assistant explanations reference versioned evidence with source IDs and timestamps. | Reject unsupported numbers, hidden private data and model-issued actions. |
| FT-17 | Verify accessibility, licensing, attribution, privacy, operational limits and recovery per enabled capability. Marketing WebGL and scroll motion honor reduced motion with a still frame and remain presentation-only. | Disable unapproved sharing or trading without losing lawful read-only functions. |

## Version 1 contracts

| Record | Minimum fields | Invariant |
|---|---|---|
| Instrument | ID, underlying ID, kind, network, issuer, venue, mint or market, quote, decimals, multiplier history | Ticker is display metadata. Effective intervals cannot conflict. |
| Observation | ID, instrument, source, price kind, unit, session, observed UTC, received UTC, delay, quality, value | Never substitute an aggregate for a fill or reference. |
| Ledger event | Account, mode, network, signature and event index or venue fill ID, quantity, asset, fee currency, type, timestamp, finality | Enforce unique identity per source and reconcile cross-provider duplicates. |
| Analysis run | ID, version, as-of, input IDs, cash flows, shocks, costs, result, missing coverage | Replaying the same inputs gives the same numeric result. |
| Trade intent | ID, mode, wallet, network, input/output IDs, amount, minimum, fee bound, expiry, message digest, request ID | Changed terms invalidate approval. No secret or signed bytes stored. |
| Execution attempt | Intent ID, idempotency key, signature or order ID, transitions, fill IDs, actual fees | Only verified outcomes change settled holdings. |

Use integer base units for movement, decimal arithmetic for valuation and explicit rounding at venue or presentation boundaries. Serialize large raw quantities as decimal strings. Each persisted schema carries a version. Readers reject unsupported versions with a diagnostic.

## Financial acceptance examples

- A $100 initial holding appreciating to $110 followed by a $50 deposit ends at $160. Investment gain is $10 and cash-flow-adjusted return is 10%. Split periods around external flows and chain the returns.
- Ten units at $20 with a doubled display multiplier and a halved per-display-unit price still equal $200. Check raw versus displayed units before applying corporate actions.
- A $102 share-equivalent token and synchronized $100 reference imply +2%. A closed-session comparison must state the age of the last close. Missing reference yields no percentage.
- A $1,000 account with $600 of unlevered exposure and $400 cash loses $60 under a 10% asset shock before costs. Gross exposure divided by equity is 0.6. Do not compute the ratio for nonpositive equity.
- For histories use FIFO analytical lots initially, expose unpriced amounts and record benchmark calendars. Annualization, return interval and sample count accompany volatility. Model liquidation using venue rules and price paths. Defer composite risk scores until calibrated.

## Transaction states

Draft → quoted → validated → reviewed → signed → submitted → confirmed → finalized → reconciled. Rejection or expiration before signing ends the attempt. A transport timeout after submission enters unknown until chain or venue evidence resolves it. Finalized failures can still incur fees. A partial fill records its own events and remaining quantity. Never show “completed” for pending or unreconciled execution.

## Open evidence

Confirm actual provider entitlements, exchange display rights, SDK compatibility, historical depth, margin parity, authorized markets and spend limits separately. No default expiry threshold, tradable mint list or jurisdiction is approved by these documents.

### CP-12c/d Orca swap route (FT-11, FT-12 · D18, D19)

Route `fathom-devnet-orca-swap-v1` swaps native SOL for devUSDC (`BRjpCHtyQLNCo8gqRUr8jtdAj5AjPYQaoqbvcZiHok1k`) on the Orca Whirlpool `3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt` (program `whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc`, tick spacing 64). Devnet only.

- **Message.** Version 0. Instructions in order: create a one-use seeded wrapped SOL account funded with spend plus rent, initialize it, create the wallet's devUSDC associated token account idempotently, `swap` with exact input, `a_to_b` true and the minimum below, close the wrapped account to the wallet. Only the system, token, associated token and whirlpool programs may appear.
- **Rehearsal.** Decode the pool and reject any other mints, spacing, layout or an empty pool. Simulate once with a minimum of one base unit to read the estimate, set the reviewed minimum to the estimate less 1% (floor), simulate again and read the fee.
- **Signing gate.** Enabled only when the final simulation succeeds and: wallet lamports fall by exactly spend plus fee plus rent (rent only when the devUSDC account did not exist), devUSDC received is at least the minimum, the wrapped account holds no lamports afterwards, the fee is within 1,000,000 lamports and the transaction fits 1,232 bytes. Any other result blocks approval.
- **Reconcile.** Finalized evidence is accepted only when wallet SOL before and after, devUSDC before and after, and the refreshed balances reproduce spend, minimum, fee and rent exactly. Rent is the cluster's token account minimum and applies only when the account did not exist before. A failed transaction keeps only the fee. Events: `swap` SOL (negative), `swap` devUSDC (positive), `fee`, optional `rent`. Replay appends nothing new.
- **Buy direction (CP-12d).** `side: buy` spends devUSDC (exact input) for SOL. Instructions: create and initialize a one-use wrapped SOL account funded with rent only, `swap` with `a_to_b` false and the maximum price limit using tick arrays above the current one, close the wrap. No token account is created and no rent is paid. The rehearsal refuses when the devUSDC balance is below the input. Signing needs the simulated devUSDC change to equal exactly minus the input, SOL received (wallet change plus fee) at least the minimum, the wrap closed and the fee within the cap. Reconcile accepts a fill only when finalized devUSDC before minus after equals the reviewed spend and SOL received is at least the minimum. Events: `swap` devUSDC (negative), `swap` SOL (gross positive), `fee`. `/api/reconcile` takes `side` (`sell` default, `buy`).
- **Display.** devUSDC has six decimals. It is a devnet test token and is never mixed with Circle USDC.

### CP-16a Perpetual market state (FT-05 · D21)

`GET /api/research/perp` returns `{observedAt, network: "mainnet", symbol, unit, session, lastClose, health, market, funding, book, reference, referenceConfigured, comparison, executable: false}` for NVDA. Responses are cached for 5 seconds.

- **Units.** Prices are USD per contract and one contract tracks one NVDA share, as the venue states. Order size is in contracts with a lot step from `baseLotsDecimals`. Funding figures are percent. Positive means longs pay shorts.
- **Funding.** `hourlyPct` is the rate paid each hour (one eighth of `eightHourPct`). Daily carry is the hourly rate times 24 applied to a stated notional, with the payer named.
- **Feed health.** `fresh`: statistics are no more than 60 seconds old and the book slot is within 150 slots of the mark slot. `stale`: older statistics. `gap`: the book and mark come from different moments. Missing data is never filled.
- **Comparison.** `comparison.ok` is true only when the feed is fresh, the market status is active and a share reference exists. Otherwise it carries a reason (`feed-gap`, `venue-closed`, `no-reference`) and no percentages. While the US cash session is closed the share reference is the last regular close and the label says so.
- **Depth.** Market orders of $1,000 and $10,000 on each side walk the book and report average price and slippage against the mid. A side without enough depth reports `filled: false` with the notional that did fill.
- **Boundary.** `executable` is always false. Nothing authenticates, signs or sends.

### CP-17a Paper perpetual simulation (FT-13 · D23)

`POST /api/simulate/perp` with `{side: "long"|"short", notionalUsd, collateralUsd}` (both positive, collateral may be zero, each at most 10,000,000). Replies 400 for invalid input, 409 `stale-feed` or `venue-closed` when the venue state cannot support new exposure, 502 on outage. Otherwise `{ok: false, reason}` (`no-depth`, `beyond-first-tier`, `invalid-input`) or the modeled result with `executable: false`.

- **Fill.** The order walks the live book. A shortfall in depth is a partial fill and the position is sized to what fills. `slippageBps` is against the mid.
- **Margin.** `initialMargin = |size| × mark / maxLeverage` where `maxLeverage` is the first tier. `maintenanceMargin = initialMargin × maintenanceFactor`. Equity is collateral after the estimated taker fee, plus unsettled funding (zero for a new position), plus `size × (mark − entry)`. `accepted` is true when collateral after the fee covers initial margin.
- **Liquidation.** Isolated price where equity equals maintenance margin. Null when no positive price does. `uniformLiquidationMove` is the uniform change of all marks at which the buffer is zero.
- **Stress.** Uniform moves of -30 to +30 percent in steps of 10 with equity, buffer and a text state.
- **Funding.** Per day at the current hourly rate. Negative is paid, so a long pays at a positive rate.
- **Parity.** The rule is replayed against `fixtures/venue-margin-parity.json` in `packages/portfolio/perp.test.ts`.

### CP-21a Alerts (FT-15 · D24)

- **Metrics.** `sol-usd` (CoinGecko, fresh within 10 minutes), `nvda-perp-mark` and `nvda-perp-funding-8h` (Phoenix, venue feed fresh and within 2 minutes). Account balances and positions are never metrics.
- **Rule.** `{id: metric:op:threshold, metric, op: above|below, threshold (finite, not negative except funding), cooldownMs 5 min to 7 days, createdAt}`. At most 20 rules, no duplicates.
- **State per rule.** `side` (met, unmet or null for no baseline), `lastFiredAt`, `suppressed`.
- **Firing.** On a usable reading the rule becomes met when `value > threshold` (above) or `value < threshold` (below), strictly. The first usable reading sets the baseline and never fires. An event is created only for unmet to met, outside the cooldown, and once per `ruleId@observedAt`. A crossing inside the cooldown increments `suppressed` and creates nothing.
- **Withholding.** Missing, stale, future dated (over 60 s ahead) or non-finite readings change nothing and are reported as skipped.
- **Consent.** `consent: off` evaluates nothing and adds nothing. Switching resets every `side` to no baseline.
- **Event.** `{id, ruleId, metric, op, threshold, value, observedAt, firedAt, source, text, read}`. The text names the reading, direction, threshold and last value and holds no account data. Inbox keeps the newest 100.
- **Storage.** Version 1 JSON in the browser. Anything that fails strict parsing is reported and left untouched.

### CP-21b Wallet sign-in and server alerts (FT-15 · D25)

- **Challenge.** `POST /api/auth/challenge {address}` returns `{nonce, message, expiresAt}`. The message follows the template in `packages/solana/auth-message.ts` exactly (address, domain taken from Host, nonce, issued and expiry stamps at most 5 minutes apart, and the sentence that it authorizes no transaction, transfer or spending). At most 3 challenges stay pending per address.
- **Verify.** `POST /api/auth/verify {address, nonce, signature (base64)}` consumes the stored challenge for that nonce and address, verifies ed25519 over the stored text, then sets `fathom_session` (HttpOnly, SameSite=Strict, Path=/, 7 days, Secure on https). Failure is a uniform 401. A signature for another address, another text, a used or expired nonce is refused. At most 10 live sessions per address.
- **Guards.** State changing routes need JSON, `Origin` equal to `Host` (missing Origin is refused) and a per-key rate limit (`AUTH_RATE_PER_MINUTE`, default 20 for sign-in). Ownership comes from the session only.
- **Alerts API.** `GET /api/alerts` returns `{store, revision}` (`revision -1` when none). `PUT {store, revision}` validates with `parseStore` and saves by compare and set, 409 with the current state on conflict. `DELETE` removes the owner's row. `POST /api/alerts/check` evaluates on the server's own readings.
- **Tick.** `POST /api/alerts/tick` with `Authorization: Bearer ALERTS_TICK_TOKEN` evaluates every owner with at least one rule and alerts on, 100 per page, at most 2,000 per call, and returns only `{owners, changed, events, conflicts, readings}`. Unset or short token returns 503, wrong token 401.
- **Persistence.** `auth_challenge_v1`, `auth_session_v1` (token stored as SHA-256), `alert_store_v1` (version 1 store, revision).

### CP-21c Optional browser push (FT-15 · D26)

- **Config.** Push is enabled only when `VAPID_SUBJECT` (`mailto:` or https), `VAPID_PUBLIC_KEY` (87 base64url characters) and `VAPID_PRIVATE_KEY` (43) are all valid. Otherwise `GET /api/push/key` is 503 and the page says push is not set up.
- **Subscription.** `POST /api/push/subscribe {subscription: {endpoint, keys: {p256dh, auth}}, detail: boolean}` for the signed-in wallet. The endpoint must be https, on an allow-listed vendor host (FCM, Mozilla, Apple, Windows notify), with no port, credentials or fragment, and at most 1,000 characters. Invalid is 400, signed out 401, cross-site 403. At most 5 per wallet, and an endpoint belongs to the last wallet that saved it. `DELETE {endpoint}` removes only the caller's own row. `POST /api/push/status {endpoint}` returns `{subscribed, detail}` for the caller only.
- **Delivery.** After the tick or a signed-in check stores events, one summary push goes to each of the owner's subscriptions. Payload `{v: 1, title, body, tag}`. Body is "An alert you saved has crossed. Open Fathom to see it." for one event, or "N alerts you saved have crossed. Open Fathom to see them." for several, unless that subscription chose detail, then it carries the first event's text and "and N more." when there are several. `tag` is the first event's id. TTL 1 hour, urgency normal, 5 second timeout. A 404 or 410 removes the subscription. Any other failure is counted and ignored. `POST /api/push/test` (3 per minute) sends a fixed test text.
- **Service worker.** `/sw.js` (served `no-cache`) always shows a notification, caps title 80, body 200 and tag 100 characters, and on click focuses an open `/alerts` tab or opens `/alerts`. It never opens a URL from the payload.
- **Persistence.** `push_subscription_v1` (endpoint primary key, owner, keys, detail, created).

### CP-22a Versioned reports (FT-16 · D27)

- **Evidence.** `{id, label, value, unit (USD, percent, percent-8h), source (coingecko, phoenix, fmp, fathom), observedAt, visibility (public, private)}`. The page builds public evidence from `/api/sol`, `/api/research/perp` and `/api/research/nvidia` through the same checks the alerts use. The share price and the comparison are evidence only when the share reference is fresh and the server did not withhold the comparison.
- **Claims.** Fixed sentences, one number form per unit (2 decimals for USD and percent, 4 for the funding rate), each citing the evidence IDs behind it. No claim contains a time. Evidence missing, older than 15 minutes at build time, or dated more than a minute in the future yields a limitation and no claim. An empty report states that it makes no claims.
- **Verifier.** A report is valid only if every claim cites at least one known evidence ID, every number in its text equals a formatted value of the evidence it cites, IDs are unique and every evidence item supports a claim. Saved history is accepted only if the whole store parses strictly (version 1, at most 20 versions, 64 character hex IDs) and every report verifies.
- **Version identity.** SHA-256 over the canonical content without `createdAt`. An identical latest version is not saved again. Newest first.
- **Public copy.** Private evidence and every claim that cites it are removed and a limitation says so. Downloads use this copy.
- **Boundary.** Browser-local (`fathom.reports.v1`), no server table, no balances, no model. Nothing is requested until the user presses the button.

### CP-22b Evidence-checked summaries (FT-16 · D13, D28)

- **Endpoint.** `GET /api/reports/summary` returns `{available}` only. `POST` takes `{report}` (JSON, same origin, at most 30,000 characters), strictly parsed, verified, reduced to the public copy, and needs at least one claim. Responses: 200 `{summary: {sentences: [{text, evidence[]}]}, model}`, 400 invalid, 403 cross-site, 415 not JSON, 422 `{error: "rejected", reason}` with reason `format`, `unknown-evidence`, `unsupported-number`, `unsupported-source`, `advice` or `link`, 429 limited or capped, 502 `unavailable` or `blocked`, 503 not configured.
- **Acceptance rule.** Valid only if 1 to 6 sentences, each 1 to 280 characters, each citing 1 to 6 known evidence IDs, with every number equal to a formatted value of its cited evidence, only sources its cited evidence comes from, no links and no advice or prediction wording. Any failure rejects the whole output.
- **Limits.** 5 per minute per client key, `SUMMARY_DAILY_CAP` per process per UTC day (default 200), one provider attempt of at most 25 seconds.
- **Boundary.** No wallet data, no balances, no tools, no actions. The key stays on the server and is sent only in a header.

### CP-23 Release gates (FT-17 · D29)

- **Accessibility.** Every page and a built report with a summary must have no serious or critical axe findings for WCAG 2 A, AA and 2.1 A, AA on desktop and mobile, exactly one main landmark and one level 1 heading, and a focusable first control. Text contrast is at least 4.5:1 on its actual background, including tinted panels and heatmap tiles.
- **Secrets.** No configured secret value, credential-shaped string, server-only module, source map or `NEXT_PUBLIC_` variable in the production browser bundle, no configured secret value in tracked files or history, no tracked env file except `.env.example`.
- **Outage.** With providers, RPC and database unreachable and optional keys blank, no API route answers 500, leaks text or takes more than 5 seconds. Approval refuses mainnet, paper and crafted bodies. Tick and push endpoints answer 503, a summary answers 502 without text, and pages say what is unavailable.
- **Recovery.** A dump restores to a scratch database with equal per-table row counts. A clone of committed HEAD with no configuration installs with the frozen lockfile, passes lint, typecheck, unit and a production build, migrates a new database and boots as an image.
- **Matrix.** [RELEASE](RELEASE.md) lists exactly the enabled capabilities, their off switches, what is NOT RUN, unresolved defects with FT and US IDs, and the rollback procedure.

### CP-16b Phoenix account health (FT-07, FT-05 · D22)

`POST /api/phoenix/account` with `{owner}` returns `{authority, slot, state, registered, subaccounts[], omittedSubaccounts, totalEquityUsd}`. `registered` is false for state `uninitialized`. Each subaccount carries the venue's `equityUsd`, `effectiveCollateralUsd`, `withdrawableUsd`, `unrealizedPnlUsd`, `unsettledFundingUsd`, `maintenanceMarginUsd`, `initialMarginUsd`, `riskState`, `riskTier`, plus `bufferUsd` and `usagePct` and `positions[]` with `omittedPositions`.

- **Derived values.** `bufferUsd` is effective collateral minus maintenance margin. `usagePct` is maintenance margin over effective collateral times 100 and is null when collateral is not positive. Nothing else is calculated. A liquidation price appears only when the venue reports a positive one.
- **Positions.** Side comes from the sign of `basePositionLots`. Size is in contracts when the market's lot decimals could be read and in lots otherwise. Positions are ordered by notional and capped at 12 per subaccount. At most 10 non-empty subaccounts are listed.
- **Failures.** An invalid address is 400 before any venue request. A response for a different authority, a malformed amount or a missing required field is discarded as invalid (502). An unknown record is 404. Outage is 502. 15 requests per minute and 3 in flight.
- **Boundary.** The route is POST only with `Cache-Control: private, no-store`. The UI sends nothing until the user presses the button and offers no trading action.

### CP-15a Tracker verification (FT-05, FT-12 · D20)

`GET /api/research/tracker` returns `{observedAt, network: "mainnet", mint, symbol, verdict, executable: false, checks[], sources[]}`. `checks` are `{id, label, status, detail}` with status `pass`, `warn`, `fail`, `info` or `unavailable`. Statuses are always rendered as text.

- **Mint.** The mint address comes from CoinGecko `platforms.solana`. The account is read at finalized commitment with a mainnet endpoint and accepted only when the account owner matches the token program (`spl-token` or `spl-token-2022`) and the mint is initialized. The on-chain metadata symbol must equal the expected symbol, otherwise identity fails and the verdict is `blocked`.
- **Controls.** A paused mint fails. A transfer hook with a program warns (the program is not reviewed). Frozen new accounts warn. Mint, freeze and permanent delegate authorities warn as issuer dependence.
- **Scaling.** With `scaledUiAmountConfig`, the multiplier in effect is the new one once its effective time has passed. A change that is still pending warns because displayed balances shift without a transfer. Amounts everywhere stay raw base units until displayed.
- **Routes.** One sell sample (a tenth of one token in raw units) and one buy sample (1 USDC) are quoted read-only. Price impact is a percentage. More than 1% warns. A missing route, rate limit, invalid payload or timeout is `unavailable` with its reason.
- **Verdict.** `incomplete` when the mint cannot be read, `blocked` when any check fails, otherwise `verified`. `execution` is always `unavailable` and `executable` is always false while execution is devnet-only. Results with an unavailable read are not cached.

### CoinGecko data contract (FT-03, FT-04, FT-05, FT-08, FT-10 · D17)

Product screens carry no fixtures. Every market number is a CoinGecko observation with its own `observedAt`, or an explicit unavailable state.

| Surface | Source | Contract |
|---|---|---|
| Discover heatmap, table, chart | `/coins/markets`, `/coins/{id}/market_chart` | One read feeds all three. Tile area is the square root of market cap, color is the selected return capped at ±10%. Stablecoins are hidden with a visible count. A missing day stays missing and the chart is labeled partial. |
| Trending pools | `/onchain/networks/solana/trending_pools` | Price, 24h change, volume, liquidity, valuation and age. Flags: low liquidity (<$100k), new pool (<7 days), unknown liquidity, unknown age. Failure is isolated from the heatmap. |
| NVIDIA | CoinGecko `nvidia-xstock` + FMP `/stable/quote` | Tracker price and Solana mint (`platforms.solana`) from CoinGecko. Share reference from FMP. Regular session needs observations within 60 seconds. A closed market compares only against the 16:00 ET close. Holidays are not modeled. No perpetual source: the perp card says no venue is connected. A missing, stale or misaligned input withholds the percentage with its reason. |
| Wallet valuation | `/simple/token_price/solana` + SOL market price | Pure `valueHoldings`. Prices older than 1 hour are excluded. Unpriced tokens are listed apart and excluded from the total. Devnet has no market value. At most 300 funded mints in batches of 100. A pricing outage returns balances with `valuation.status = unavailable`. |
| Paper trading | `/coins/solana/market_chart/range` (daily) | Fixed window 1-15 Dec 2026, at most 91 days. Fetched server side and used for both display and save validation. Prices unavailable means the account is paused. |

Client rules: plan selects host and header, payloads are Zod validated, cache TTLs are 60 s (markets), 300 s (charts) and 1 h (static), in-flight dedupe, concurrency 4, 429 cooldown honoring `Retry-After`, categorized errors that never expose URLs or keys. Test servers may point the client at a loopback stub only through `FATHOM_TEST_COINGECKO_BASE` (`http://127.0.0.1:<port>`).

### CP-02 wire conventions

Version 1 uses UTC timestamps with millisecond precision and half-open effective intervals [validFrom, validUntil). Null end means open-ended. Symbol search returns candidates only. Resolve by stable ID at a specified time. A conflicting mapping invalidates registry construction. Multipliers are positive decimal strings per interval. Base-unit conversion never applies a display multiplier or rounds excess precision. Missing price observations carry null. Fixture identifiers do not authorize execution.

### FT-03 · SOL aggregate preview

One shared server reader per process coalesces requests, waits at least 60 seconds between attempts and respects longer Retry-After periods. The 5-second timeout and 2-minute stale / 15-minute discard thresholds are initial display defaults for SOL/USD only. A failed refresh marks any retained result stale immediately. This aggregate cannot price an executable order. Source contract [CoinGecko Simple Price](https://docs.coingecko.com/reference/simple-price).

CP-05 research preview accepts a verified registry mapping, USD per raw token, USD per share and an explicit session. Maximum regular-session skew is 60 seconds. Closed comparisons require the exact supplied last close. No comparison across multiplier boundaries. These display-only figures cannot set execution terms.

Paper trading supports whole SOL on real CoinGecko daily closes over the fixed window 1-15 Dec 2026 (D17). Prices are fetched server side, so a crafted request cannot supply its own. A day without a close is null and rejects any fill on it. If prices are unavailable the account is paused. A server-validated versioned action list is replayed from PostgreSQL via an anonymous HTTP-only session cookie, with no signing transport. A step is a buy, sell or hold. No overdrafts, shorts or fills on missing observations. The stress test has no built-in account. It starts from user-entered amounts or a priced wallet lookup.
