#!/usr/bin/env bash
# Proves a backup of the local database restores completely. Dumps `fathom` straight into a scratch database
# (no dump file is written), compares the row count of every table, then drops the scratch database.
# Prints table names and counts only, never row contents.
set -euo pipefail
cd "$(dirname "$0")/.."

db=(docker compose --env-file .env.local exec -T db)
scratch=fathom_restore_check
psql=("${db[@]}" psql -U fathom -v ON_ERROR_STOP=1 -At)

"${psql[@]}" -d fathom -c "DROP DATABASE IF EXISTS $scratch" >/dev/null
"${psql[@]}" -d fathom -c "CREATE DATABASE $scratch" >/dev/null
trap '"${psql[@]}" -d fathom -c "DROP DATABASE IF EXISTS $scratch" >/dev/null' EXIT

"${db[@]}" pg_dump -U fathom --no-owner --no-privileges fathom | "${db[@]}" psql -U fathom -d "$scratch" -v ON_ERROR_STOP=1 -q >/dev/null

counts() {
  local name=$1
  local tables
  tables=$("${psql[@]}" -d "$name" -c "SELECT schemaname||'.'||tablename FROM pg_tables WHERE schemaname IN ('public','drizzle') ORDER BY 1")
  for t in $tables; do
    printf '%s %s\n' "$t" "$("${psql[@]}" -d "$name" -c "SELECT count(*) FROM $t")"
  done
}

original=$(counts fathom)
restored=$(counts "$scratch")
echo "$restored"
if [[ "$original" == "$restored" ]]; then
  echo "PASS restore matches: $(echo "$original" | wc -l) tables, $(echo "$original" | awk '{s+=$2} END {print s}') rows"
else
  echo "FAIL restore differs from the original" >&2
  diff <(echo "$original") <(echo "$restored") >&2 || true
  exit 1
fi
