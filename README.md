<p align="center">
  <img src="apps/web/app/icon.png" alt="Fathom mark" width="72" />
</p>

<p align="center">
  <img src="docs/assets/fathom-cover.webp" alt="Fathom. Investment made easy to execute and easy to understand. Teal depth curves on a near-black field." width="100%" />
</p>

# Fathom

**Investment made easy to execute and easy to understand.**

Fathom is a Solana research and investment workspace. Start from a market without a wallet, compare what you would own, see the effect on your holdings, then review every cost before you approve a transaction. The first loop proves SOL/USDC. The second proves a share, tracker and perpetual can be compared without conflating them.

## Live preview

[Open Fathom](https://fathom-app-alpha.vercel.app/) · [Discover](https://fathom-app-alpha.vercel.app/discover) · [Research](https://fathom-app-alpha.vercel.app/research) · [Trade](https://fathom-app-alpha.vercel.app/trade)

Suggested walkthrough: landing → Discover → Research → Portfolio → Simulator → Trade. Execution is **devnet-only**. Jupiter quotes stay indicative.

These Chromium captures show the app at desktop and mobile widths.

### Desktop

<table>
  <tr><th>Landing</th><th>Discover</th></tr>
  <tr>
    <td><img src="docs/assets/desktop-landing.webp" alt="Desktop Fathom landing with brand hero and teal depth field" width="560" /></td>
    <td><img src="docs/assets/desktop-discover.webp" alt="Desktop Discover with SOL chart, ranked table and CoinGecko attribution" width="560" /></td>
  </tr>
  <tr><th>Research</th><th>Trade</th></tr>
  <tr>
    <td><img src="docs/assets/desktop-research.webp" alt="Desktop NVIDIA instrument comparison across share, tracker and perpetual" width="560" /></td>
    <td><img src="docs/assets/desktop-trade.webp" alt="Desktop spot review with indicative Jupiter quote and portfolio impact" width="560" /></td>
  </tr>
  <tr><th colspan="2">Portfolio</th></tr>
  <tr>
    <td colspan="2"><img src="docs/assets/desktop-portfolio.webp" alt="Desktop portfolio with read-only balances (earlier build)" width="720" /></td>
  </tr>
</table>

### Mobile

<table>
  <tr><th>Landing</th><th>Trade</th></tr>
  <tr>
    <td><img src="docs/assets/mobile-landing.webp" alt="Mobile Fathom landing with stacked hero and Explore markets CTA" width="310" /></td>
    <td><img src="docs/assets/mobile-trade.webp" alt="Mobile spot review with Sell SOL quote and portfolio impact stacked" width="310" /></td>
  </tr>
</table>

## How it works

![Five steps from discovery to approval. Discover markets, compare instruments, see portfolio impact, rehearse a devnet spot review, then approve once and recover by signature.](docs/assets/investment-flow.svg)

1. **Discover without a wallet.** Ranked markets and a focused chart keep range, source and empty/stale states explicit. Live SOL quotes stay separate from chart history.
2. **Compare instruments honestly.** Research shows NVIDIA as a reference share, tokenized tracker and perpetual with distinct units and unavailable trading for those instruments.
3. **See portfolio impact before size.** A wallet lookup is marked to market with CoinGecko prices, and the stress test starts from those holdings. Paper replay uses real SOL daily closes and never calls signing transport.
4. **Review a spot path on devnet.** Trade fetches an indicative Jupiter quote, shows impact, then rehearses a wallet-bound SOL→sink effect (`fathom-devnet-sol-sink-v1`) with simulated balance deltas.
5. **Approve once, recover by signature.** After a successful simulation, Wallet Standard `solana:signTransaction` on `solana:devnet` posts exact bytes to `/api/approve`. The server verifies, claims one attempt row, relays once, and can recover ambiguous results.

## Architecture

![Architecture diagram showing the browser and Wallet Standard above a Next.js app, PostgreSQL attempt store, execution packages, and Solana RPC for devnet simulate and send.](docs/assets/system-architecture.svg)

| Layer | Responsibility |
| --- | --- |
| **`apps/web`** | Next.js App Router UI, same-origin APIs for quote, rehearse, approve, balances and paper |
| **`packages/execution`** | Jupiter quotes, unsigned review, SOL→sink spot route, approval verification, devnet RPC helpers |
| **`packages/portfolio`** | Ledger, paper steps, attempt store (single claim), Drizzle + PostgreSQL |
| **`packages/markets`** | CoinGecko adapter, cache and degraded states |
| **`packages/solana`** | Address checks, balance reads, native receipt helpers |
| **`packages/contracts`** | Shared units and formatting |

Provider payloads stay behind adapters. Paper paths cannot import live signing. Secrets live in ignored root `.env.local` only.

## Scope and evidence

- **Verified locally.** Research through paper, indicative quotes, unsigned SOL→sink rehearsal, and wallet approve + single-relay (offline/e2e). See [progress](docs/PROGRESS.md).
- **Devnet boundary (D14).** Execution targets Solana devnet. Mainnet stays research-only. Interim spot effect is SOL→sink because Jupiter lacks reliable devnet DEX liquidity for this loop.
- **Not claimed yet.** Live funded approve smoke, fill reconciliation (CP-14c), and a real devnet Jupiter swap route.
- **Not investment advice.** Review every cost and route before you approve a transaction.

## Quick start

### Docker (fastest)

Needs only Docker with Compose v2.

```bash
git clone https://github.com/AhindraD/fathom.git && cd fathom
bash scripts/docker-setup.sh            # builds the image, starts PostgreSQL, migrates, runs the app
# bash scripts/docker-setup.sh --down   # stop (data volume is kept)
```

The script creates `.env.local` from `.env.example` with a generated database password, builds the image from the repo `Dockerfile` (about 2 minutes cold, cached after) and serves [http://localhost:3000](http://localhost:3000). The first run stops after creating `.env.local`: add your `COINGECKO_API_KEY` and `COINGECKO_API_PLAN` (required, they power the live SOL price and attribution), plus `SOLANA_RPC_URL` and `JUPITER_API_KEY`, then rerun it. Keys are read at runtime and are never baked into the image.

### From source

Use Node.js **24** and pnpm **12.26.0**. On Windows, use WSL2 Ubuntu.

```bash
pnpm install --frozen-lockfile --strict-peer-dependencies
test -f .env.local || cp .env.example .env.local
pnpm db:up
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). `pnpm db:up` starts Docker PostgreSQL 17, writes local credentials into `.env.local` when blank, and runs Drizzle migrations. Put `COINGECKO_API_KEY` and `COINGECKO_API_PLAN` (required for live SOL data), `SOLANA_RPC_URL`, `JUPITER_API_KEY` and optional `HELIUS_API_KEY` in `.env.local`. Never put a wallet secret there. Never use `NEXT_PUBLIC_` for secrets.

### Regression checks

```bash
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm build
CI=1 pnpm test:e2e
```

Install Chromium with `pnpm --filter @fathom/web exec playwright install chromium` if needed. Integration and browser tests use the local `fathom_test` database. Keep port 3000 free for `CI=1` e2e, or reuse a running app when `CI` is unset.

## Repository map

| Path | What’s inside |
| --- | --- |
| `apps/web/` | Product UI, API routes, Playwright e2e |
| `Dockerfile`, `compose.yaml`, `scripts/docker-setup.sh` | Image, database, migrate and app services, one-command setup || `packages/execution/` | Quotes, rehearse, spot route, approval |
| `packages/portfolio/` | Ledger, paper, attempts, Drizzle |
| `packages/markets/` | CoinGecko client (markets, charts, onchain pools, token prices) and the NVIDIA tracker comparison |
| `packages/solana/` | RPC balance and receipt helpers |
| `packages/contracts/` | Shared identity and units |
| `docs/` | [Intent](docs/LOI.md), [specs](docs/SPECS.md), [testing](docs/TESTING.md), [decisions](docs/DECISIONS.md), [progress](docs/PROGRESS.md) |
| `docs/assets/` | README cover, icon, screenshots and diagrams |

## Hackathon

Built for the [Long Tail CoinGecko](https://superteam.fun/earn/hackathon/long-tail#tracks-section) tracks on Superteam Earn.
