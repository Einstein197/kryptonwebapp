// Dumps every row of every public.* table (using the service-role key, so
// RLS never gets in the way) as plain INSERT statements, in FK-safe order,
// with identity sequences fixed up at the end of each table. Produces a
// single .sql file meant to run with `psql -f` (or Supabase SQL editor)
// against a brand-new, EMPTY Supabase project's public schema - run
// schema.sql (the concatenated migrations) first.
//
// Run from the repo root: node scripts/migrate/export-data.js
"use strict";

const fs = require("fs");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");

function loadEnv() {
  const envPath = path.join(__dirname, "..", "..", ".env");
  const content = fs.readFileSync(envPath, "utf8");
  const env = {};
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^([A-Z_0-9]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const env = loadEnv();
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// FK-safe order: every table only depends on tables listed before it.
// Each entry: [tableName, orderByColumn, hasIdentityPk (bigint identity column name or null)]
const TABLES = [
  ["users", "id", null],
  ["crop_types", "id", null],
  ["tree_types", "id", null],
  ["farm_themes", "id", null],
  ["farm_vehicles", "id", null],
  ["milestones", "id", null],
  ["daily_challenge_types", "id", null],
  ["battle_pass_tiers", "tier", null],
  ["pvp_tiers", "tier", null],
  ["pvp_upgrades", "id", null],
  ["export_daily_leaderboard_processed", "reward_day", null],
  ["pvp_bot_rotations", "rotation_day", null],
  ["feed_types", "id", null],
  ["export_orders", "id", "id"],
  ["farm_owned_vehicles", "user_id", null],
  ["farm_owned_themes", "user_id", null],
  ["farm_orchard_trees", "id", "id"],
  ["farm_fruit_stock", "user_id", null],
  ["farm_fruit_crafts", "user_id", null],
  ["farm_crafted_fruit_products", "user_id", null],
  ["farm_milestones_claimed", "user_id", null],
  ["farm_daily_challenge_progress", "user_id", null],
  ["battle_pass_subscriptions", "user_id", null],
  ["farm_battle_pass_claims", "user_id", null],
  ["stars_purchases", "id", "id"],
  ["pvp_profiles", "user_id", null],
  ["farm_pvp_upgrades_owned", "user_id", null],
  ["pvp_bots", "id", "id"],
  ["market_offers", "id", "id"],
  ["pending_ad_rewards", "id", null],
  ["ad_views", "id", "id"],
  ["server_error_log", "id", "id"],
  ["farm_states", "user_id", null],
  ["farm_tiles", "id", "id"],
  ["farm_silo", "user_id", null],
  ["animal_types", "id", null],
  ["export_contribution_log", "id", "id"],
  ["export_daily_leaderboard_payouts", "reward_day", null],
  ["export_contributions", "order_id", null],
  ["pvp_battle_log", "id", "id"],
  ["farm_feed_stock", "user_id", null],
  ["farm_animals", "id", "id"],
  ["farm_animal_products", "user_id", null],
  ["farm_product_crafts", "user_id", null],
  ["farm_crafted_products", "user_id", null],
];

const PAGE_SIZE = 1000;
const BATCH_INSERT_SIZE = 500;

function sqlLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "object") {
    // jsonb columns come back as parsed objects/arrays from supabase-js
    return `'${JSON.stringify(value).replace(/'/g, "''")}'::jsonb`;
  }
  // strings, timestamps, dates, uuids all arrive as strings
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function fetchAllRows(table, orderCol) {
  const rows = [];
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .order(orderCol, { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}

async function main() {
  const outLines = ["BEGIN;", ""];
  let totalRows = 0;

  for (const [table, orderCol, identityCol] of TABLES) {
    const rows = await fetchAllRows(table, orderCol);
    totalRows += rows.length;
    console.log(`${table}: ${rows.length} rows`);
    if (rows.length === 0) continue;

    const columns = Object.keys(rows[0]);
    const overriding = identityCol ? " OVERRIDING SYSTEM VALUE" : "";
    outLines.push(`-- ${table} (${rows.length} rows)`);

    for (let i = 0; i < rows.length; i += BATCH_INSERT_SIZE) {
      const batch = rows.slice(i, i + BATCH_INSERT_SIZE);
      const valuesSql = batch
        .map((row) => `  (${columns.map((c) => sqlLiteral(row[c])).join(", ")})`)
        .join(",\n");
      outLines.push(
        `INSERT INTO public.${table} (${columns.join(", ")})${overriding} VALUES\n${valuesSql};`
      );
    }

    if (identityCol) {
      outLines.push(
        `SELECT setval(pg_get_serial_sequence('public.${table}', '${identityCol}'), COALESCE((SELECT MAX(${identityCol}) FROM public.${table}), 1), true);`
      );
    }
    outLines.push("");
  }

  outLines.push("COMMIT;");

  const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "_");
  const outPath = path.join(__dirname, `krypton_data_${timestamp}.sql`);
  fs.writeFileSync(outPath, outLines.join("\n"), "utf8");

  console.log(`\nWrote ${outPath}`);
  console.log(`Total rows exported: ${totalRows}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
