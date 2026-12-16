#!/usr/bin/env bash
# Clean-machine rehearsal. Clones the committed HEAD (no untracked files, no node_modules, no .env.local) into a
# scratch directory, then proves a stranger can install, check, build, migrate a brand-new database and boot the
# container image. Stages that need private configuration copy .env.local into the clone only after the
# no-configuration stages finish. Prints stage names and pass/fail only, never environment values.
# Needs port 3000 free for the browser suite (stop the dev app first). Usage: bash scripts/release-rehearsal.sh [--quick]
set -uo pipefail
cd "$(dirname "$0")/.."
src=$PWD
work=${REHEARSAL_DIR:-/tmp/fathom-clean}
quick=0; [[ "${1:-}" == "--quick" ]] && quick=1
pass=0; fail=0
stage() { # name, command...
  local name=$1; shift
  if "$@" >"$work.log.$pass$fail" 2>&1; then echo "PASS  $name"; pass=$((pass+1)); else echo "FAIL  $name (see $work.log.$pass$fail)"; fail=$((fail+1)); fi
}

rm -rf "$work" "$work".log.*
git clone -q "$src" "$work"
echo "revision $(git -C "$work" rev-parse --short HEAD), clean clone at $work, uncommitted changes in source: $(git status --porcelain | wc -l)"
[[ -e "$work/.env.local" ]] && { echo "FAIL clone unexpectedly contains .env.local"; exit 1; }
cd "$work"

stage "install --frozen-lockfile" pnpm install --frozen-lockfile
stage "lint" pnpm lint
stage "typecheck" pnpm typecheck
stage "unit tests" pnpm test:unit
stage "production build without any configuration" pnpm build

cp "$src/.env.local" .env.local
fresh=fathom_clean_check
db=(docker compose --env-file .env.local exec -T db)
"${db[@]}" psql -U fathom -d fathom -Atc "DROP DATABASE IF EXISTS $fresh" >/dev/null
"${db[@]}" psql -U fathom -d fathom -Atc "CREATE DATABASE $fresh" >/dev/null
migrate_fresh() {
  local url
  url=$(node -e 'const {parseEnv}=require("node:util");const u=new URL(parseEnv(require("node:fs").readFileSync(".env.local","utf8")).DATABASE_URL);u.pathname="/'"$fresh"'";process.stdout.write(u.toString())')
  DATABASE_URL=$url pnpm --filter @fathom/portfolio exec drizzle-kit migrate
}
tables() { "${db[@]}" psql -U fathom -d $fresh -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='public'"; }
stage "migrate a brand-new database" migrate_fresh
echo "      tables created in the new database: $(tables)"
"${db[@]}" psql -U fathom -d fathom -Atc "DROP DATABASE IF EXISTS $fresh" >/dev/null

if [[ $quick == 0 ]]; then
  stage "integration tests against Postgres" pnpm test:integration
  stage "browser suite (desktop and mobile)" env CI=1 pnpm test:e2e
  stage "container image builds from the clean tree" docker build -q -t fathom-web:rehearsal .
  boot_image() {
    local id ok=1 url
    url=$(node -e 'const {parseEnv}=require("node:util");const e=parseEnv(require("node:fs").readFileSync(".env.local","utf8"));process.stdout.write("postgresql://fathom:"+e.FATHOM_DB_PASSWORD+"@db:5432/fathom")')
    id=$(docker run -d --rm --network fathom_default -p 127.0.0.1:3199:3000 --env-file ./.env.local -e DATABASE_URL="$url" fathom-web:rehearsal) || return 1
    for _ in $(seq 1 40); do curl -fsS -o /dev/null http://127.0.0.1:3199/ 2>/dev/null && { ok=0; break; }; sleep 1; done
    if [[ $ok == 0 ]]; then
      for path in /alerts /discover /api/sol; do
        [[ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:3199$path")" =~ ^(200|502|503)$ ]] || ok=1
      done
    fi
    docker stop "$id" >/dev/null
    return $ok
  }
  stage "container image boots and serves pages" boot_image
fi

echo "rehearsal: $pass passed, $fail failed"
[[ $fail == 0 ]]
