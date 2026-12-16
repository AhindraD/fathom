#!/usr/bin/env bash
# Runs the outage and exposure drill with no network except loopback. Needs a production build (pnpm build) and an
# unprivileged user namespace (unshare -rn). Nothing outside this process is contacted, so no provider key is spent.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -d apps/web/.next ]] || { echo "Run pnpm build first." >&2; exit 2; }
exec unshare -rn bash -c 'ip link set lo up && exec node scripts/release-drill.mjs'
