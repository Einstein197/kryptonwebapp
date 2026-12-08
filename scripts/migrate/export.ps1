# Dumps the Krypton database (schema + all data, public schema only) from
# the CURRENT owner's Supabase project, ready to hand off and import into
# a new, empty Supabase project. See README.md in this folder for the full
# step-by-step process.
#
# Usage:
#   $env:SOURCE_DB_URL = "postgresql://postgres:PASSWORD@db.<project-ref>.supabase.co:5432/postgres"
#   .\export.ps1
#
# Get SOURCE_DB_URL from: Supabase Dashboard > Project Settings > Database
# > Connection string > URI. Use the "Direct connection" string; if your
# network can't reach it, use the "Session pooler" string instead - either
# works for pg_dump.

if (-not $env:SOURCE_DB_URL) {
    Write-Error "Set `$env:SOURCE_DB_URL` to the SOURCE project's connection string first (see comment at the top of this script)."
    exit 1
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$out = "krypton_dump_$timestamp.sql"

pg_dump $env:SOURCE_DB_URL `
    --schema=public `
    --no-owner `
    --no-privileges `
    --no-comments `
    --file=$out

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$tableCount = (Select-String -Path $out -Pattern '^CREATE TABLE').Count
Write-Host "Dump written to: $out"
Write-Host "Tables included: $tableCount"
Write-Host ""
Write-Host "This file contains ALL player data (Telegram ids, names, farm state, PVP history)."
Write-Host "Treat it as sensitive - send it to the new owner over a private channel, not a public link."
