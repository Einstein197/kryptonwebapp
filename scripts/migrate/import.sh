#!/usr/bin/env bash
set -euo pipefail

# Restores a dump produced by export.sh into a NEW, EMPTY Supabase project.
# See README.md in this folder for the full step-by-step process.
#
# Usage:
#   TARGET_DB_URL="postgresql://postgres:PASSWORD@db.<new-project-ref>.supabase.co:5432/postgres" \
#     ./import.sh krypton_dump_20261204_120000.sql
#
# Get TARGET_DB_URL from: your NEW Supabase project > Project Settings >
# Database > Connection string > URI. The target project's "public" schema
# must be empty - this is meant to run exactly once, right after creating
# the new project.

: "${TARGET_DB_URL:?Set TARGET_DB_URL to the TARGET (new, empty) project's connection string first (see comment at the top of this script)}"
DUMP_FILE="${1:?Usage: TARGET_DB_URL=... ./import.sh path/to/krypton_dump_*.sql}"

if [ ! -f "$DUMP_FILE" ]; then
  echo "File not found: $DUMP_FILE" >&2
  exit 1
fi

psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -f "$DUMP_FILE"

echo
echo "Import finished. Row counts on the new database (sanity check):"
psql "$TARGET_DB_URL" -c "
select 'users' as table_name, count(*) from public.users
union all select 'farm_states', count(*) from public.farm_states
union all select 'pvp_profiles', count(*) from public.pvp_profiles
union all select 'export_orders', count(*) from public.export_orders
order by 1;
"
