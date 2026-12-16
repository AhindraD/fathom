#!/usr/bin/env bash
# One-command Fathom setup with Docker: database, migrations and the web app.
#
#   bash scripts/docker-setup.sh            build the image from this repo and start everything
#   bash scripts/docker-setup.sh --down     stop the stack (data volume is kept)
#
# Secrets live in .env.local (never in the image). Blank keys disable that capability.
set -euo pipefail
cd "$(dirname "$0")/.."

DOWN=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --down) DOWN=1 ;;
    -h|--help) sed -n '2,7p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

command -v docker >/dev/null || { echo "Docker is required: https://docs.docker.com/get-docker/" >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required." >&2; exit 1; }

compose=(docker compose --env-file .env.local --profile app)

if [[ $DOWN -eq 1 ]]; then
  [[ -f .env.local ]] || { echo "Nothing to stop (no .env.local)."; exit 0; }
  "${compose[@]}" down
  exit 0
fi

# 1. Environment file with a generated database password. Existing values are preserved.
if [[ ! -f .env.local ]]; then
  cp .env.example .env.local
  chmod 600 .env.local
  echo "Created .env.local from .env.example"
fi
if ! grep -Eq '^FATHOM_DB_PASSWORD=.+' .env.local; then
  password="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  sed -i -E '/^(FATHOM_DB_PASSWORD|DATABASE_URL)=[[:space:]]*$/d' .env.local
  printf '\nFATHOM_DB_PASSWORD=%s\nDATABASE_URL=postgresql://fathom:%s@127.0.0.1:5432/fathom\n' "$password" "$password" >> .env.local
  echo "Generated a local database password in .env.local"
fi

echo "Configured keys (names only):"
missing=0
# CoinGecko powers the live SOL price and attribution, so the app is not complete without it.
for key in COINGECKO_API_KEY COINGECKO_API_PLAN; do
  if grep -Eq "^${key}=.+" .env.local; then echo "  $key configured"; else echo "  $key MISSING (required)"; missing=1; fi
done
for key in SOLANA_RPC_URL JUPITER_API_KEY; do
  if grep -Eq "^${key}=.+" .env.local; then echo "  $key configured"; else echo "  $key missing (devnet and quote features stay off)"; fi
done
if [[ $missing -eq 1 ]]; then
  echo
  echo "Add the required CoinGecko values to .env.local, then rerun: bash scripts/docker-setup.sh" >&2
  exit 1
fi

# 2. Image: built from this repo's Dockerfile (cached after the first run, about 2 minutes cold).
echo "Building the image"
"${compose[@]}" build app

# 3. Database, migrations (one-shot service) and app.
"${compose[@]}" up -d --wait app

echo
echo "Fathom is running: http://localhost:3000"
echo "Logs:   docker compose --env-file .env.local --profile app logs -f app"
echo "Stop:   bash scripts/docker-setup.sh --down"
