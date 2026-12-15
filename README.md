# Fathom

Investment made easy to execute and easy to understand.

**Execution development is devnet-only.** The app currently supports research, paper scenarios and unsigned inspection. There is no connected wallet signing or submission flow. Mainnet quotes stay read-only.

## Run locally

Use Node.js 24, pnpm 12.26.0 and Docker Compose. From the repository root run

```sh
pnpm install --frozen-lockfile --strict-peer-dependencies
test -f .env.local || cp .env.example .env.local
pnpm db:up
pnpm dev
```

Open [Fathom](http://localhost:3000). Database setup initializes blank local database credentials and migrates Docker PostgreSQL 17 using Drizzle. Keep provider keys in the ignored root .env.local. Never put a wallet secret there.

| Page | Evidence available |
|---|---|
| /discover | SOL market data and labeled sample history |
| /research | Illustrative NVIDIA share, tracker and perp comparison |
| /portfolio | Public wallet reads and recent native activity. Sample performance is separate from wallet returns. |
| /simulator | Risk scenarios and paper replay with PostgreSQL persistence |
| /trade | Indicative Jupiter quotes and optional unsigned mainnet route checks. No order placement. |

## Verify

With port 3000 free, run `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration`, `pnpm build` and `CI=1 pnpm test:e2e`. Install Chromium with `pnpm --filter @fathom/web exec playwright install chromium` if needed. Integration and browser tests use the local fathom_test database.

See [progress and next steps](docs/PROGRESS.md), [test evidence](docs/TESTING.md) and [implementation order](docs/LOI.md).
