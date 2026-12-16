<p align="center">
  <img src="apps/web/app/icon.png" alt="Fathom mark" width="72" />
</p>

<p align="center">
  <img src="docs/assets/fathom-cover.webp" alt="Fathom. Investment made easy to execute and easy to understand. Teal depth curves on a near-black field." width="100%" />
</p>

# Fathom

**Investment made easy to execute and easy to understand.**

Fathom is a Solana research and investment workspace. Start from a market without a wallet, compare what you would own, see the effect on your holdings, then review every cost before you approve a transaction. The first loop proves SOL/USDC. The second proves a share, tracker and perpetual can be compared without conflating them.

**Powered by CoinGecko.** Every price, return, chart, trending pool, wallet valuation and paper-trading path in the product is read live from the CoinGecko API. There is no sample data in the app. See [How Fathom uses CoinGecko](#how-fathom-uses-coingecko).

## Demo video

<p align="center">
  <a href="https://www.youtube.com/watch?v=DYe_u5Fr9Lc" title="Watch the Fathom demo on YouTube">
    <img src="docs/demos/demo2-yt-thubmnail.jpg" alt="Fathom full product tour: know the cost before you sign. Watch on YouTube." width="100%" />
  </a>
</p>

[Watch the Fathom full product tour on YouTube](https://www.youtube.com/watch?v=DYe_u5Fr9Lc).

## Live preview

[Open Fathom](https://fathom-app-alpha.vercel.app/) · [Discover](https://fathom-app-alpha.vercel.app/discover) · [Research](https://fathom-app-alpha.vercel.app/research) · [Trade](https://fathom-app-alpha.vercel.app/trade)

Suggested walkthrough: landing → Discover → Research → Portfolio → Simulator → Trade. Execution is **devnet-only**. Jupiter quotes stay indicative.

These Chromium captures show the app at desktop and mobile widths.

### Desktop

<table>
  <tr><th>Landing</th><th>Discover · CoinGecko heatmap</th></tr>
  <tr>
    <td><img src="docs/demos/fathom-hero-scroll.gif" alt="Desktop Fathom landing with brand hero and teal depth field"  /></td>
    <td><img src="docs/assets/desktop-discover.png" alt="Desktop Discover with a live CoinGecko return heatmap: tile area follows market cap, color follows 7 day return" /></td>
  </tr>
  <tr><th>Research · NVDAx vs NVDA</th><th>Discover · onchain trending</th></tr>
  <tr>
    <td><img src="docs/assets/desktop-research.png" alt="Desktop NVIDIA comparison with the NVDA reference share, the NVDAx tracker and the NVDA-PERP perpetual side by side"  /></td>
    <td><img src="docs/assets/desktop-trending.png" alt="Trending Solana pools from CoinGecko onchain data with liquidity, age and low-liquidity warnings"  /></td>
  </tr>
  <!-- <tr><th>Research · Phoenix perpetual market (read-only)</th><th>Research · Tracker verification</th></tr>
  <tr>
    <td><img src="docs/assets/desktop-research-perp.png" alt="Perpetual market panel for NVDA-PERP: mark versus venue index and share reference, funding per hour with longs pay shorts, daily carry, open interest, leverage, fees, order book depth for $1,000 and $10,000 orders and the last eight hourly funding rates" width="560" /></td>
    <td><img src="docs/assets/desktop-research-tracker.png" alt="Tracker verification checklist for the NVDAx mint: identity, pause, hook, default state, scaled amounts, issuer powers, sell and buy routes and execution unavailable" width="560" /></td>
  </tr> -->
  <!-- <tr><th colspan="2">Research · paper perpetual simulation against the live book</th></tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/assets/desktop-research-perp-sim.png" alt="Paper short on NVDA-PERP: sells 16.6 contracts, fee, initial and maintenance margin, free collateral, modeled liquidation price, move to liquidation, funding per day and a stress table from minus 30 to plus 30 percent" width="640" /></td>
  </tr> -->
  <tr><th colspan="2">Alerts · thresholds on public readings, one inbox message per crossing (stubbed readings)</th></tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/assets/desktop-alerts.png" alt="Alerts page: latest SOL, NVDA-PERP mark and funding readings with sources, three saved thresholds, and one inbox message that SOL crossed above 150" width="640" /></td>
  </tr>
  <!-- <tr><th colspan="2">Portfolio · Phoenix perpetual account health, read-only (synthetic values)</th></tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/assets/desktop-portfolio-phoenix.png" alt="Phoenix account section on Portfolio for a mainnet address: venue portfolio value, collateral, maintenance margin, margin buffer, venue risk state and open positions with the venue's liquidation prices" width="560" /></td>
  </tr> -->
  <!-- <tr><th>Trade · devnet swap rehearsal</th><th>Portfolio · devnet ledger</th></tr>
  <tr>
    <td><img src="docs/assets/desktop-trade.png" alt="Top of the Trade page with a connected Phantom wallet, the devnet account and an indicative Jupiter quote with portfolio impact" width="400" /></td>
    <td><img src="docs/assets/desktop-portfolio.png" alt="Portfolio for a devnet address with the Fathom devnet ledger showing a reconciled Orca swap, its fee and token account rent, and an earlier sink transfer" width="400" /></td>
  </tr> -->
  <!-- <tr><th colspan="2">Buy SOL · devUSDC to SOL rehearsal on the pinned Orca pool, simulated and not signed</th></tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/assets/desktop-trade-buy.png" alt="Devnet rehearsal for Buy SOL: spend 0.1 devUSDC, the Orca pool estimate and minimum in SOL, the simulated wallet change and devUSDC spent, and the approve button" width="640" /></td>
  </tr> -->
  <!-- <tr><th colspan="2">Wallet connect shows each wallet's own name and logo</th></tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/assets/desktop-wallet-connect.png" alt="Connect buttons on Trade for Phantom, Solflare and Backpack, each with its own logo" width="560" /></td>
  </tr> -->
</table>

### Mobile

<table>
  <tr><th>Landing</th><th>Trade</th></tr>
  <tr>
    <td><img src="docs/assets/mobile-landing.webp" alt="Mobile Fathom landing with stacked hero and Explore markets CTA" width="310" /></td>
    <td><img src="docs/assets/mobile-trade.png" alt="Top of the mobile Trade page with a connected Phantom wallet and the quote form" width="310" /></td>
  </tr>
</table>

## How it works

![Five steps from discovery to approval. Discover markets, compare instruments, see portfolio impact, rehearse a devnet spot review, then approve once and recover by signature.](docs/assets/investment-flow.svg)

1. **Discover without a wallet.** A live CoinGecko heatmap and ranked table cover the Solana ecosystem with a 7 or 14 day range. Pick an asset for its daily history and an evidence table of every UTC day. A "Trending on Solana" table adds onchain pools with liquidity, age and risk flags. Range, source and empty, stale or partial states stay explicit. Live SOL quotes stay separate from chart history.
2. **Compare instruments honestly.** Research shows NVIDIA as a reference share, a tokenized tracker and a perpetual with distinct units. The tracker price and Solana mint come from CoinGecko, the share price from FMP. The percentage is shown only when the two are time-aligned, otherwise it is withheld with the reason. The perpetual comes from Phoenix's public API and is read-only: mark and venue index, funding direction and carry, order book depth and leverage limits, with a stale or out-of-sync feed withholding the comparison. A paper simulator fills a long or short against the live book and applies the venue's margin rule, which is checked against real Phoenix accounts, to show margin, a modeled liquidation price, funding and a stress table. Portfolio can also read a Phoenix account's venue margin, risk state and liquidation prices for a mainnet address, only when asked and never as a trading action. Alerts save a threshold on SOL, the NVDA perpetual mark or its funding rate and put one message in an inbox when it crosses, with a quiet period and an off switch. By default they stay in the browser and only run while the page is open. Signing in with a wallet signs a plain message (it cannot move funds) and keeps the alerts on your account, private to that wallet, where `pnpm alerts:worker` can check them in the background. A Tracker verification checklist reads the tracker mint on mainnet (token program, pause and hook controls, scaled-amount multiplier, issuer powers) and quotes both routes read-only, then states that execution is unavailable because Fathom executes on devnet only.
3. **See portfolio impact before size.** A wallet lookup is marked to market with CoinGecko prices and the stress test starts from those holdings. Paper trading replays real SOL daily closes and never calls signing transport.
4. **Review a swap on devnet.** Trade fetches an indicative Jupiter quote and shows portfolio impact. The rehearsal then builds a real swap on one pinned Orca Whirlpool (`fathom-devnet-orca-swap-v1`): Sell SOL swaps SOL for devUSDC, Buy SOL swaps devUSDC you already hold back for SOL, simulates it twice (an estimate, then the reviewed minimum at 1% slippage) and checks the exact wallet, token and rent movement before anything can be signed. The devnet pool sets its own price, so the Jupiter quote is a mainnet reference only.
5. **Connect, approve once, recover by signature.** Connect a Wallet Standard wallet on the Trade page. After a successful simulation, `solana:signTransaction` on `solana:devnet` posts exact bytes to `/api/approve`. The server verifies, claims one attempt row, relays once, and can recover ambiguous results. Check the fill on-chain to reconcile it: finalized balance changes must reproduce the review exactly, and the swap legs, fee and any new token account rent are written once to the devnet ledger. Portfolio then lists that ledger for the address.

## How Fathom uses CoinGecko

CoinGecko is the market-data backbone. The browser never talks to CoinGecko and never sees the key: all calls go through one server-side client, [`packages/markets/coingecko.ts`](packages/markets/coingecko.ts), behind our own `/api/*` routes.

| Product feature                     | CoinGecko endpoint                                                                           | What it drives                                                                                                                                | If CoinGecko is missing or slow                                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Discover heatmap and table**      | `/coins/markets` (category `solana-ecosystem`, plus SOL, BTC, ETH; 24h, 7d, 14d, 30d change) | Treemap tiles (area follows the square root of market cap, color follows the return, capped at ±10%), ranked table, search, stablecoin filter | Error state with Retry. No prices are shown instead of guesses                                                          |
| **Asset chart and evidence drawer** | `/coins/{id}/market_chart` (daily)                                                           | Price chart, period return, a table of every UTC day behind the chart                                                                         | Missing days stay missing and the chart is labeled "Partial history"                                                    |
| **Trending on Solana**              | `/onchain/networks/solana/trending_pools` (GeckoTerminal)                                    | Pools with price, 24h change, volume, liquidity, age and warnings for low liquidity, new pools and unknown liquidity                          | The table shows its own error. The heatmap is unaffected                                                                |
| **Live SOL/USD check**              | `/simple/price`                                                                              | An on-demand aggregate, kept visibly separate from chart history. A stale answer never replaces a chart price                                 | Marked stale or unavailable                                                                                             |
| **NVIDIA tokenized tracker**        | `/coins/markets?ids=nvidia-xstock`, `/coins/nvidia-xstock` (`platforms.solana`)              | NVDAx price and its Solana mint on Research and the landing page                                                                              | The comparison is withheld with a reason                                                                                |
| **Wallet valuation**                | `/simple/token_price/solana` plus SOL from `/coins/markets`                                  | USD value, weights and cash for a mainnet wallet lookup. The stress test starts from these holdings                                           | Tokens without a fresh price are listed separately and left out of the total. An outage says so and balances still show |
| **Paper trading**                   | `/coins/solana/market_chart/range` (daily, fixed window)                                     | Real SOL closes for 1 to 15 Dec 2026, fetched server side for both display and save validation                                                | Paper trading pauses. Nothing fills from placeholder prices                                                             |

**Client behavior.** The plan picks the host and header: `demo` uses `api.coingecko.com` with `x-cg-demo-api-key`, every paid plan uses `pro-api.coingecko.com` with `x-cg-pro-api-key`. Payloads are validated with Zod at the edge. Responses are cached with a TTL (markets 60 s, charts 5 min, static metadata 1 h), identical in-flight requests are deduplicated, concurrency is capped at 4, and a 429 starts a cooldown that honors `Retry-After`. Failures surface only as `unconfigured`, `limited`, `unavailable` or `invalid`, never with a URL or key.

**Honesty rules.** Gaps are never interpolated. A price older than an hour is excluded from valuation. A CoinGecko aggregate is never treated as an executable price: Jupiter quotes stay separate and indicative. Onchain tokens are unvetted and always shown with liquidity and age. Stablecoins are hidden from the heatmap with a visible count. "Data provided by CoinGecko" is linked on Discover.

**What CoinGecko does not provide, and what we did.** CoinGecko prices the tokenized NVIDIA tracker but not the underlying NVDA share, so the share reference comes from Financial Modeling Prep (`FMP_API_KEY`). Without it the comparison is withheld rather than estimated. No perpetual source is connected.

**Developer tooling.** The project ships CoinGecko's keyless MCP server, its Docs MCP and the CoinGecko agent skill in [`.cursor/`](.cursor) for building against the API. They are tooling only. The app never calls MCP at runtime.

**Verification.** The client has 15 unit tests (plans, cache, dedupe, 429, validation, onchain, token prices, ranges). `packages/markets/probe-coingecko.mjs` is a read-only capability probe that never prints the key. Browser tests run against a loopback CoinGecko stub, so CI needs no key and the real key never reaches the test server. Live results are recorded in [progress](docs/PROGRESS.md). The decision is [D17](docs/DECISIONS.md).

## Architecture

![Architecture diagram showing the browser and Wallet Standard above a Next.js app, PostgreSQL attempt store, execution packages, and Solana RPC for devnet simulate and send.](docs/assets/system-architecture.svg)

| Layer                                | Responsibility                                                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **`apps/web`**                       | Next.js App Router UI, same-origin APIs for quote, rehearse, approve, balances and paper                                                         |
| **`packages/execution`**             | Jupiter quotes, unsigned review, pinned Orca SOL/devUSDC swap builder (both directions) and rehearsal, approval verification, devnet RPC helpers |
| **`packages/portfolio`**             | Ledger, paper steps, attempt store (single claim), Drizzle + PostgreSQL                                                                          |
| **`packages/markets`**               | CoinGecko client (cache, rate limits, validation, degraded states), NVIDIA tracker comparison                                                    |
| **`packages/portfolio`** `valuation` | Pure USD valuation of wallet holdings from CoinGecko prices                                                                                      |
| **`packages/solana`**                | Address checks, balance reads, native receipt helpers                                                                                            |
| **`packages/contracts`**             | Shared units and formatting                                                                                                                      |

Provider payloads stay behind adapters. Paper paths cannot import live signing. Secrets live in ignored root `.env.local` only.

## Scope and evidence

- **No fixtures in the product (D17).** Screens show live CoinGecko data or an explicit unavailable state. Test doubles exist only inside automated tests.
- **Verified locally.** Live CoinGecko reads on Discover, Research, wallet valuation and paper trading (checked against the real API on a demo key), indicative quotes, the Orca swap rehearsal, and wallet approve + single-relay (offline/e2e). A funded devnet run of the swap (rehearse, sign with a local key file, approve once, reconcile) finalized and was independently checked on-chain and in the ledger. See [progress](docs/PROGRESS.md).
- **Known limits.** The NVIDIA percentage is often withheld because the share and tracker must be within 60 seconds in the regular US session. Closed-market comparison uses the 16:00 ET close only and holidays are not modeled. Wallet pricing covers up to 300 funded mints. Returns from transaction history are not computed. The e2e suite cannot exercise a real wallet extension.
- **Devnet boundary (D14).** Execution targets Solana devnet. Mainnet stays research-only. Jupiter has no devnet liquidity, so the executable devnet route is a swap between SOL and devUSDC (both directions) on one pinned Orca Whirlpool. The earlier SOL→sink transfer route is retired from the UI and kept only for reconciling past attempts.
- **Not claimed yet.** Signing with a real browser wallet extension (proven with a Wallet Standard fixture and a local key file), a Jupiter devnet route, and any other pair than SOL and devUSDC. devUSDC is Orca's devnet test token, not Circle USDC, and the pool is shared test liquidity that can change or empty.
- **Not investment advice.** Review every cost and route before you approve a transaction.

## Quick start

### Docker (fastest)

Needs only Docker with Compose v2.

```bash
git clone https://github.com/AhindraD/fathom.git && cd fathom
bash scripts/docker-setup.sh            # builds the image, starts PostgreSQL, migrates, runs the app
# bash scripts/docker-setup.sh --down   # stop (data volume is kept)
```

The script creates `.env.local` from `.env.example` with a generated database password, builds the image from the repo `Dockerfile` (about 2 minutes cold, cached after) and serves [http://localhost:3000](http://localhost:3000). The first run stops after creating `.env.local`: add your `COINGECKO_API_KEY` and `COINGECKO_API_PLAN` (required, they power every price, chart, heatmap and valuation), plus `SOLANA_RPC_URL`, `JUPITER_API_KEY` and `FMP_API_KEY` (the NVDA share reference), then rerun it. Keys are read at runtime and are never baked into the image.

### From source

Use Node.js **24** and pnpm **12.26.0**. On Windows, use WSL2 Ubuntu.

```bash
pnpm install --frozen-lockfile --strict-peer-dependencies
test -f .env.local || cp .env.example .env.local
pnpm db:up
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). `pnpm db:up` starts Docker PostgreSQL 17, writes local credentials into `.env.local` when blank, and runs Drizzle migrations. Put `COINGECKO_API_KEY` and `COINGECKO_API_PLAN` (`demo`, `basic`, `analyst`, `lite`, `pro` or `enterprise`; required, since all market data is live), `SOLANA_RPC_URL`, `JUPITER_API_KEY`, `FMP_API_KEY` (optional: without it the NVIDIA share comparison is withheld) and optional `HELIUS_API_KEY` in `.env.local`. To check what your key and plan can read, run `node packages/markets/probe-coingecko.mjs "/simple/price?ids=solana&vs_currencies=usd"` (it never prints the key). Never put a wallet secret there. Never use `NEXT_PUBLIC_` for secrets.

### Release checks

`pnpm release:rehearse` (clean clone to running image), `pnpm release:drill` (provider, RPC and database outage), `pnpm release:scan` (browser bundle, files and history for secrets) and `pnpm db:restore-check` (backup restores). The readiness matrix, limits and rollback are in [docs/RELEASE.md](docs/RELEASE.md).

### Regression checks

```bash
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm build
CI=1 pnpm test:e2e
```

Background alert checks need `ALERTS_TICK_TOKEN` (32 or more random characters) in `.env.local` and the app's environment, then `pnpm alerts:worker` in a second terminal.

Optional browser notifications for signed-in wallets need `VAPID_SUBJECT` (a `mailto:` or https contact), `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. Create the pair with `node scripts/vapid-keys.mjs`. No account with a push company is needed, browsers' own push services deliver them. Notifications say only that an alert crossed unless you choose to show the text.

The Reports page (`/reports`) builds a dated snapshot of the public readings. Each claim cites the reading behind it, anything stale or missing is listed as a limitation, versions are saved in the browser, and downloads omit private data.

Install Chromium with `pnpm --filter @fathom/web exec playwright install chromium` if needed. Integration and browser tests use the local `fathom_test` database. Keep port 3000 free for `CI=1` e2e, or reuse a running app when `CI` is unset.

## Repository map

| Path                                                    | What’s inside                                                                                                                                                                                                                 |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/`                                             | Product UI, API routes, Playwright e2e                                                                                                                                                                                        |
| `Dockerfile`, `compose.yaml`, `scripts/docker-setup.sh` | Image, database, migrate and app services, one-command setup                                                                                                                                                                  |
| `packages/execution/`                                   | Quotes, Orca swap route and rehearsal, approval                                                                                                                                                                               |
| `packages/portfolio/`                                   | Ledger, paper, attempts, Drizzle                                                                                                                                                                                              |
| `packages/markets/`                                     | CoinGecko client (markets, charts, onchain pools, token prices) and the NVIDIA tracker comparison                                                                                                                             |
| `packages/solana/`                                      | RPC balance and receipt helpers                                                                                                                                                                                               |
| `packages/contracts/`                                   | Shared identity and units                                                                                                                                                                                                     |
| `docs/`                                                 | [Intent](docs/LOI.md), [specs](docs/SPECS.md), [testing](docs/TESTING.md), [decisions](docs/DECISIONS.md), [progress](docs/PROGRESS.md), [blockers and owner actions](docs/BLOCKERS.md), [release readiness](docs/RELEASE.md) |
| `docs/assets/`                                          | README cover, icon, screenshots and diagrams                                                                                                                                                                                  |

## Hackathon

Built for the [Long Tail CoinGecko](https://superteam.fun/earn/hackathon/long-tail#tracks-section) tracks on Superteam Earn.
