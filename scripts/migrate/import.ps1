# Restores a dump produced by export.ps1 into a NEW, EMPTY Supabase project.
# See README.md in this folder for the full step-by-step process.
#
# Usage:
#   $env:TARGET_DB_URL = "postgresql://postgres:PASSWORD@db.<new-project-ref>.supabase.co:5432/postgres"
#   .\import.ps1 krypton_dump_20261204_120000.sql
#
# Get TARGET_DB_URL from: your NEW Supabase project > Project Settings >
# Database > Connection string > URI. The target project's "public" schema
# must be empty - this is meant to run exactly once, right after creating
# the new project.

param(
    [Parameter(Mandatory = $true)][string]$DumpFile
)

if (-not $env:TARGET_DB_URL) {
    Write-Error "Set `$env:TARGET_DB_URL` to the TARGET (new, empty) project's connection string first (see comment at the top of this script)."
    exit 1
}

if (-not (Test-Path $DumpFile)) {
    Write-Error "File not found: $DumpFile"
    exit 1
}

psql $env:TARGET_DB_URL -v ON_ERROR_STOP=1 -f $DumpFile
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "Import finished. Row counts on the new database (sanity check):"
psql $env:TARGET_DB_URL -c "select 'users' as table_name, count(*) from public.users union all select 'farm_states', count(*) from public.farm_states union all select 'pvp_profiles', count(*) from public.pvp_profiles union all select 'export_orders', count(*) from public.export_orders order by 1;"
