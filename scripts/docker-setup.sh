#!/usr/bin/env bash
# One-command Fathom setup with Docker: database, migrations and the web app.
#
#   bash scripts/docker-setup.sh            pull the published image and start everything
#   bash scripts/docker-setup.sh --build    build the image locally instead of pulling
#   bash scripts/docker-setup.sh --image ghcr.io/you/fathom:tag
#   bash scripts/docker-setup.sh --down     stop the stack (data volume is kept)
#
# Secrets live in .env.local (never in the image). Blank keys disable that capability.
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE="${FATHOM_IMAGE:-ghcr.io/ahindrad/fathom:latest}"
BUILD=0
DOWN=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --build) BUILD=1 ;;
    --down) DOWN=1 ;;
    --image) IMAGE="${2:?--image needs a reference}"; shift ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done
export FATHOM_IMAGE="$IMAGE"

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
for key in SOLANA_RPC_URL COINGECKO_API_KEY JUPITER_API_KEY; do
  if grep -Eq "^${key}=.+" .env.local; then echo "  $key configured"; else echo "  $key missing (related features stay off)"; fi
done

# 2. Image: pull the published one, fall back to a local build.
if [[ $BUILD -eq 1 ]]; then
  echo "Building $IMAGE locally"
  "${compose[@]}" build app
else
  echo "Pulling $IMAGE"
  if ! "${compose[@]}" pull app; then
    echo "Pull failed (image not published or no access). Building locally instead."
    "${compose[@]}" build app
  fi
fi

# 3. Database, migrations (one-shot service) and app.
"${compose[@]}" up -d --wait app

echo
echo "Fathom is running: http://localhost:3000"
echo "Logs:   docker compose --env-file .env.local --profile app logs -f app"
echo "Stop:   bash scripts/docker-setup.sh --down"
