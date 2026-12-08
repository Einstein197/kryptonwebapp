// One-off import of the legacy Krypton bot SQLite DB (Krypton.db, kept
// local-only - see .gitignore) into the Supabase `users` / `ad_views`
// tables. Safe to re-run: it skips straight to a no-op if ad_views already
// has rows, so it can't double-import.
//
// Usage: node scripts/migrate-legacy-db.js
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { createClient } = require("@supabase/supabase-js");

const ROOT = path.join(__dirname, "..");

function loadEnv() {
  const text = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

// SQLite TIMESTAMP columns here are "YYYY-MM-DD HH:MM:SS", written by the
// bot's own server clock with no explicit zone - treated as UTC.
function toIso(sqliteTimestamp) {
  if (!sqliteTimestamp) return new Date().toISOString();
  return new Date(sqliteTimestamp.replace(" ", "T") + "Z").toISOString();
}

async function main() {
  const env = loadEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  }

  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  const { count: existingAdViews, error: countError } = await supabase
    .from("ad_views")
    .select("id", { count: "exact", head: true });
  if (countError) throw countError;
  if (existingAdViews && existingAdViews > 0) {
    console.log(`ad_views already has ${existingAdViews} rows - assuming this already ran. Nothing to do.`);
    return;
  }

  const db = new DatabaseSync(path.join(ROOT, "Krypton.db"), { readOnly: true });

  const legacyUsers = db.prepare("SELECT id, username, firstName, balance, lastActive FROM users").all();
  console.log(`Read ${legacyUsers.length} legacy users.`);

  const usersPayload = legacyUsers.map((u) => ({
    telegram_id: Number(u.id),
    telegram_username: u.username ?? null,
    first_name: u.firstName ?? "",
    balance_sats: u.balance ?? 0,
    last_login_at: toIso(u.lastActive),
  }));

  const { data: upsertedUsers, error: upsertError } = await supabase
    .from("users")
    .upsert(usersPayload, { onConflict: "telegram_id" })
    .select("id, telegram_id");
  if (upsertError) throw upsertError;
  console.log(`Upserted ${upsertedUsers.length} users into Supabase.`);

  const telegramIdToUserId = new Map(upsertedUsers.map((u) => [u.telegram_id, u.id]));

  const legacyAdViews = db
    .prepare(
      `SELECT av.userId as userId, av.viewedAt as viewedAt, COALESCE(a.reward, 1) as reward
       FROM ad_views av
       LEFT JOIN ads a ON a.id = av.adId`
    )
    .all();
  console.log(`Read ${legacyAdViews.length} legacy ad_views.`);

  const adViewsPayload = legacyAdViews
    .map((row) => {
      const userId = telegramIdToUserId.get(Number(row.userId));
      if (!userId) return null;
      return { user_id: userId, reward_sats: row.reward, viewed_at: toIso(row.viewedAt) };
    })
    .filter(Boolean);

  if (adViewsPayload.length > 0) {
    const { error: insertError } = await supabase.from("ad_views").insert(adViewsPayload);
    if (insertError) throw insertError;
  }
  console.log(`Inserted ${adViewsPayload.length} ad_views rows into Supabase.`);

  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
