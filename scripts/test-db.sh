#!/usr/bin/env bash
set -euo pipefail
db=(docker compose --env-file .env.local exec -T db)
if [[ "$("${db[@]}" psql -U fathom -d fathom -Atc "SELECT 1 FROM pg_database WHERE datname='fathom_test'")" != 1 ]]; then
  "${db[@]}" createdb -U fathom fathom_test
fi
pnpm --filter @fathom/portfolio exec vitest run --no-file-parallelism ledger.integration.test.ts accounts.integration.test.ts
pnpm --filter @fathom/web exec vitest run lib/alert-run.integration.test.ts
