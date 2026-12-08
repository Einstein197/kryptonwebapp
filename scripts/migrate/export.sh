#!/usr/bin/env bash
set -euo pipefail

# Dumps the Krypton database (schema + all data, public schema only) from
# the CURRENT owner's Supabase project, ready to hand off and import into
# a new, empty Supabase project. See README.md in this folder for the full
# step-by-step process.
#
# Usage:
#   SOURCE_DB_URL="postgresql://postgres:PASSWORD@db.<project-ref>.supabase.co:5432/postgres" \
#     ./export.sh
#
# Get SOURCE_DB_URL from: Supabase Dashboard > Project Settings > Database
# > Connection string > URI. Use the "Direct connection" string; if your
# network can't reach it (some ISPs block the direct IPv6 route), use the
# "Session pooler" string instead - either works for pg_dump.

: "${SOURCE_DB_URL:?Set SOURCE_DB_URL to the SOURCE project's connection string first (see comment at the top of this script)}"

OUT="krypton_dump_$(date +%Y%m%d_%H%M%S).sql"

pg_dump "$SOURCE_DB_URL" \
  --schema=public \
  --no-owner \
  --no-privileges \
  --no-comments \
  --file="$OUT"

echo "Dump written to: $OUT"
echo "Tables included: $(grep -c '^CREATE TABLE' "$OUT")"
echo
echo "This file contains ALL player data (Telegram ids, names, farm state, PVP history)."
echo "Treat it as sensitive - send it to the new owner over a private channel, not a public link."
