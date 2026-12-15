#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export NVM_DIR=/home/kibi/.nvm
# shellcheck source=/dev/null
. "$NVM_DIR/nvm.sh"
nvm use 24.23.0 >/dev/null

echo "OS: $(uname -a)"
echo "Node: $(node --version)"
echo "npm: $(npm --version)"
echo "pnpm: $(pnpm --version)"
echo "git: $(git --version)"
echo "cwd: $ROOT"
echo "--- credentials (name only) ---"
KEYS=(
  COINGECKO_API_KEY
  COINGECKO_API_PLAN
  HELIUS_API_KEY
  SOLANA_RPC_URL
  SOLANA_WS_URL
  JUPITER_API_KEY
  MASSIVE_API_KEY
  FMP_API_KEY
  OPENAI_API_KEY
  DATABASE_URL
  REDIS_URL
)
for k in "${KEYS[@]}"; do
  if grep -q "^${k}=" .env.local 2>/dev/null; then
    val="$(grep "^${k}=" .env.local | head -1 | cut -d= -f2-)"
    if [ -z "$val" ]; then
      echo "${k}: blank"
    else
      echo "${k}: configured"
    fi
  else
    echo "${k}: missing"
  fi
done
echo "--- ignore ---"
git check-ignore -v -- .env.local || true
tracked="$(git ls-files -- .env.local || true)"
if [ -z "$tracked" ]; then
  echo ".env.local tracked: no"
else
  echo ".env.local tracked: YES (leak risk)"
fi
