#!/usr/bin/env bash
# Tests the migrations in a throwaway Postgres. Needs Postgres 15+ installed locally.
# It never connects to Supabase.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
[ -n "$bin" ] && PATH="$bin:$PATH"
dir="$(mktemp -d)"
as=()
if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as=(runuser -u postgres --); fi
cd "$dir"
trap '"${as[@]}" pg_ctl -D "$dir/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"${as[@]}" initdb -D "$dir/db" -A trust -U postgres >/dev/null
"${as[@]}" pg_ctl -D "$dir/db" -o "-c listen_addresses='' -k $dir" -l "$dir/log" -w start >/dev/null
run() { psql -X -q -v ON_ERROR_STOP=1 -h "$dir" -U postgres -d postgres -o /dev/null -f "$1"; }
run "$here/00_stub.sql"
run "$here/../migrations/20260512000000_baseline.sql"
run "$here/10_old_data.sql"
run "$here/../migrations/20261223000000_step1_foundation.sql"
run "$here/../migrations/20261224000000_step3_intake.sql"
run "$here/../migrations/20261225000000_step4_case_page.sql"
run "$here/20_access.sql" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE:  )?//'
run "$here/30_intake.sql" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE:  )?//'
run "$here/40_sides.sql" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE:  )?//'
echo "All database checks passed."
