#!/usr/bin/env bash
# Invoke as a non-root user. Only a fresh socket-only database is initialized.
set -euo pipefail
cd "$(dirname "$0")/../.."
export DENO_BIN="${DENO_BIN:-deno}"
bin="${PG_BIN:-$(pg_config --bindir)}"
test -x "$bin/initdb" && test -x "$bin/pg_ctl" || { echo "Set PG_BIN to PostgreSQL bin" >&2; exit 1; }
node tests/tweets/policy.mjs
"$DENO_BIN" check --no-config --node-modules-dir=none --lock=tests/tweets/deno.lock --frozen supabase/functions/beagu-tweet-v1/index.ts
"$DENO_BIN" test --no-config --node-modules-dir=none --lock=tests/tweets/deno.lock --frozen --allow-env tests/tweets/edge.mjs
node tests/tweets/admin.cjs
node tests/tweets/db.mjs
node tests/tweets/safety.mjs
node tests/tweets/identity.mjs
node tests/tweets/ui.cjs
unset PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD PGSERVICE PGOPTIONS PGSSLMODE
dir=$(mktemp -d /tmp/tweets-check-XXXXXXXX)
"$bin/initdb" -D "$dir" --locale=C -E UTF8 -A trust >/dev/null
"$bin/pg_ctl" -D "$dir" -o "-k $dir -h ''" -l "$dir/log" start
trap '"$bin/pg_ctl" -D "$dir" stop' EXIT
TWEET_TEST_SOCKET="$dir" node tests/tweets/parallel.mjs
