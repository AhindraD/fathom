#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export NVM_DIR=/home/kibi/.nvm
# shellcheck source=/dev/null
. "$NVM_DIR/nvm.sh"
nvm use 24.23.0

echo "== install =="
pnpm install --frozen-lockfile --strict-peer-dependencies 2>/dev/null || pnpm install --strict-peer-dependencies

echo "== unit =="
pnpm test:unit

echo "== lint =="
pnpm lint

echo "== typecheck =="
pnpm typecheck

echo "== build =="
pnpm build

echo "== playwright browser =="
pnpm --filter @fathom/web exec playwright install chromium
pnpm test:e2e

echo "CP-01 verify complete"
