import "server-only";
import { createServiceClient } from "../supabase/service";
import type { Database } from "../supabase/types";
import { pvpTierForRating, pvpBasePower, pvpPower, pvpPowerBucket } from "./pvp";
import type {
  PvpProfileView,
  PvpUpgradeView,
  PvpTargetView,
  PvpAttackResult,
  PvpBattleLogEntry,
  PvpLeaderboardEntry,
} from "./types";
import { logServerError } from "../error-log";

const EMPTY_UUID = "00000000-0000-0000-0000-000000000000";
const BOT_AVATAR_IMAGE_COUNT = 6;
const PVP_LEADERBOARD_SIZE = 50;
const MAX_NAME_LENGTH = 30;

function truncateName(name: string): string {
  return name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1)}…` : name;
}

function botAvatarImage(botId: number): string {
  return `/pvp/bot-avatars/${(botId % BOT_AVATAR_IMAGE_COUNT) + 1}.png`;
}

type PvpUpgradeRow = Database["public"]["Tables"]["pvp_upgrades"]["Row"];

function toPvpProfileView(row: Database["public"]["Tables"]["pvp_profiles"]["Row"]): PvpProfileView {
  return {
    rating: row.pvp_rating,
    tier: pvpTierForRating(row.pvp_rating),
    attackEnergy: row.pvp_attack_energy,
    attackEnergyUpdatedAt: row.pvp_attack_energy_updated_at,
    shieldedUntil: row.pvp_shielded_until,
    insuranceActive: row.pvp_insurance_active,
  };
}

/**
 * Lazily accrues attack energy and doubles as find-or-create for a
 * player's PVP profile (same shape as accrue_pvp_attack_energy's own
 * SQL-side find-or-create) - every PVP read goes through this first.
 */
export async function findOrCreatePvpProfile(userId: string): Promise<PvpProfileView> {
  const supabase = createServiceClient();
  const { data: row, error } = await supabase.rpc("accrue_pvp_attack_energy", { p_user_id: userId });
  if (error) throw error;
  return toPvpProfileView(row);
}

function sumUpgradeBonuses(
  upgrades: PvpUpgradeRow[],
  ownedIds: Set<string>,
  category: "attack" | "defense"
): { flat: number; percent: number } {
  let flat = 0;
  let percent = 0;
  for (const upgrade of upgrades) {
    if (upgrade.category !== category || !ownedIds.has(upgrade.id)) continue;
    if (upgrade.bonus_type === "flat") flat += upgrade.bonus_value;
    else percent += upgrade.bonus_value;
  }
  return { flat, percent };
}

export async function getPvpUpgrades(userId: string): Promise<PvpUpgradeView[]> {
  const supabase = createServiceClient();
  const [{ data: upgrades, error: upgradesError }, { data: owned, error: ownedError }] = await Promise.all([
    supabase.from("pvp_upgrades").select("*").order("category").order("tier"),
    supabase.from("farm_pvp_upgrades_owned").select("upgrade_id").eq("user_id", userId),
  ]);
  if (upgradesError) throw upgradesError;
  if (ownedError) throw ownedError;

  const ownedIds = new Set(owned.map((row) => row.upgrade_id));
  return upgrades.map((upgrade) => ({
    id: upgrade.id,
    category: upgrade.category,
    name: upgrade.name,
    emoji: upgrade.emoji,
    tier: upgrade.tier,
    costCoins: upgrade.cost_coins,
    bonusType: upgrade.bonus_type,
    bonusValue: upgrade.bonus_value,
    prerequisiteUpgradeId: upgrade.prerequisite_upgrade_id,
    owned: ownedIds.has(upgrade.id),
  }));
}

/**
 * The map: every other real player's PVP profile plus every bot farm,
 * each positioned at their stored (persisted, never regenerated) map
 * coordinates. Rough power bucket is always shown; the exact number only
 * if the viewer owns Scout Drone (see attack_pvp_target's siege_kit/
 * scout_drone special-casing).
 */
export async function getPvpMapTargets(userId: string): Promise<PvpTargetView[]> {
  const supabase = createServiceClient();

  const [viewerProfile, { data: viewerFarm, error: viewerFarmError }, { data: upgrades, error: upgradesError }, { data: viewerOwned, error: viewerOwnedError }] =
    await Promise.all([
      findOrCreatePvpProfile(userId),
      supabase.from("farm_states").select("level, grid_size").eq("user_id", userId).single(),
      supabase.from("pvp_upgrades").select("*"),
      supabase.from("farm_pvp_upgrades_owned").select("upgrade_id").eq("user_id", userId),
    ]);
  if (viewerFarmError) throw viewerFarmError;
  if (upgradesError) throw upgradesError;
  if (viewerOwnedError) throw viewerOwnedError;

  const viewerOwnedIds = new Set(viewerOwned.map((row) => row.upgrade_id));
  const viewerAttackBonus = sumUpgradeBonuses(upgrades, viewerOwnedIds, "attack");
  const viewerPower = pvpPower(
    pvpBasePower(viewerFarm.level, viewerFarm.grid_size),
    viewerAttackBonus.flat,
    viewerAttackBonus.percent
  );
  const viewerHasScoutDrone = viewerOwnedIds.has("scout_drone_1");
  const viewerTier = viewerProfile.tier;

  const [{ data: profiles, error: profilesError }, { data: bots, error: botsError }] = await Promise.all([
    supabase.from("pvp_profiles").select("user_id, pvp_rating, pvp_shielded_until, pvp_map_x, pvp_map_y").neq("user_id", userId),
    supabase.from("pvp_bots").select("*"),
  ]);
  if (profilesError) throw profilesError;
  if (botsError) throw botsError;

  const otherIds = profiles.map((p) => p.user_id);
  const idsOrPlaceholder = otherIds.length > 0 ? otherIds : [EMPTY_UUID];
  const [{ data: farms, error: farmsError }, { data: users, error: usersError }, { data: ownedRows, error: ownedRowsError }] =
    await Promise.all([
      supabase.from("farm_states").select("user_id, level, grid_size, avatar_emoji").in("user_id", idsOrPlaceholder),
      supabase.from("users").select("id, first_name").in("id", idsOrPlaceholder),
      supabase.from("farm_pvp_upgrades_owned").select("user_id, upgrade_id").in("user_id", idsOrPlaceholder),
    ]);
  if (farmsError) throw farmsError;
  if (usersError) throw usersError;
  if (ownedRowsError) throw ownedRowsError;

  const farmByUserId = new Map(farms.map((farm) => [farm.user_id, farm]));
  const nameByUserId = new Map(users.map((user) => [user.id, user.first_name]));
  const ownedIdsByUserId = new Map<string, Set<string>>();
  for (const row of ownedRows) {
    const set = ownedIdsByUserId.get(row.user_id) ?? new Set<string>();
    set.add(row.upgrade_id);
    ownedIdsByUserId.set(row.user_id, set);
  }

  const now = Date.now();

  const playerTargets: PvpTargetView[] = profiles.map((profile) => {
    const farm = farmByUserId.get(profile.user_id);
    const tier = pvpTierForRating(profile.pvp_rating);
    const defenseBonus = sumUpgradeBonuses(upgrades, ownedIdsByUserId.get(profile.user_id) ?? new Set(), "defense");
    const power = pvpPower(pvpBasePower(farm?.level ?? 1, farm?.grid_size ?? 3), defenseBonus.flat, defenseBonus.percent);
    const isShielded = !!profile.pvp_shielded_until && new Date(profile.pvp_shielded_until).getTime() > now;

    return {
      kind: "player",
      id: profile.user_id,
      name: nameByUserId.get(profile.user_id) ?? "Farmer",
      avatarEmoji: farm?.avatar_emoji ?? "🧑‍🌾",
      avatarImage: null,
      tier,
      isShielded,
      isAttackable: tier >= viewerTier && !isShielded,
      mapX: profile.pvp_map_x,
      mapY: profile.pvp_map_y,
      roughPower: pvpPowerBucket(viewerPower, power),
      exactDefensePower: viewerHasScoutDrone ? Math.round(power) : null,
    };
  });

  const botTargets: PvpTargetView[] = bots.map((bot) => {
    const isShielded = !!bot.shielded_until && new Date(bot.shielded_until).getTime() > now;
    return {
      kind: "bot",
      id: String(bot.id),
      name: bot.name,
      avatarEmoji: bot.avatar_emoji,
      avatarImage: botAvatarImage(bot.id),
      tier: bot.tier,
      isShielded,
      isAttackable: bot.tier >= viewerTier && !isShielded,
      mapX: bot.map_x,
      mapY: bot.map_y,
      roughPower: pvpPowerBucket(viewerPower, bot.defense_power),
      exactDefensePower: viewerHasScoutDrone ? bot.defense_power : null,
    };
  });

  return [...playerTargets, ...botTargets];
}

export async function attackPvpTarget(
  userId: string,
  target: { defenderUserId?: string | null; defenderBotId?: number | null }
): Promise<PvpAttackResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("attack_pvp_target", {
    p_attacker_user_id: userId,
    p_defender_user_id: target.defenderUserId ?? null,
    p_defender_bot_id: target.defenderBotId ?? null,
  });
  if (error) throw error;
  const row = data[0];
  if (!row) throw new Error("attack_pvp_target returned no row");
  return {
    ok: row.ok,
    reason: row.reason,
    attackerWon: row.attacker_won,
    ratingDelta: row.rating_delta,
    newRating: row.new_rating,
    coinsLooted: row.coins_looted,
    xpGained: row.xp_gained,
    newLevel: row.new_level,
    tilesRaided: row.tiles_raided,
    animalKilled: row.animal_killed,
    attackerEnergy: row.attacker_energy,
  };
}

export async function buyPvpUpgrade(
  userId: string,
  upgradeId: string
): Promise<{ ok: boolean; reason: string; coins: number | null }> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("buy_pvp_upgrade", { p_user_id: userId, p_upgrade_id: upgradeId });
  if (error) throw error;
  const row = data[0];
  if (!row) throw new Error("buy_pvp_upgrade returned no row");
  return { ok: row.ok, reason: row.reason, coins: row.coins };
}

/**
 * Lazily re-rolls the 20 bot farms once per UTC day - same idempotent-
 * claim idiom as closeExportDailyLeaderboardIfDue, called at the top of
 * whatever route serves the PVP map. Best-effort: this is a side task
 * (stale bots for one extra cycle is harmless), so a failure here must
 * never take down the map read itself - swallow and log instead of
 * throwing.
 */
export async function refreshPvpBotsIfDue(): Promise<void> {
  const supabase = createServiceClient();
  const { error } = await supabase.rpc("refresh_pvp_bots_if_due");
  if (error) await logServerError("refresh_pvp_bots_if_due", error, null);
}

export async function getPvpBattleLog(userId: string, limit = 50): Promise<PvpBattleLogEntry[]> {
  const supabase = createServiceClient();
  const { data: rows, error } = await supabase
    .from("pvp_battle_log")
    .select("*")
    .or(`attacker_user_id.eq.${userId},defender_user_id.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;

  const otherUserIds = new Set<string>();
  const botIds = new Set<number>();
  for (const row of rows) {
    if (row.attacker_user_id !== userId) otherUserIds.add(row.attacker_user_id);
    if (row.defender_user_id && row.defender_user_id !== userId) otherUserIds.add(row.defender_user_id);
    if (row.defender_bot_id !== null) botIds.add(row.defender_bot_id);
  }

  const [{ data: users, error: usersError }, { data: bots, error: botsError }] = await Promise.all([
    supabase.from("users").select("id, first_name").in("id", otherUserIds.size > 0 ? [...otherUserIds] : [EMPTY_UUID]),
    supabase.from("pvp_bots").select("id, name").in("id", botIds.size > 0 ? [...botIds] : [-1]),
  ]);
  if (usersError) throw usersError;
  if (botsError) throw botsError;

  const nameByUserId = new Map(users.map((user) => [user.id, user.first_name]));
  const nameByBotId = new Map(bots.map((bot) => [bot.id, bot.name]));

  return rows.map((row) => {
    const isAttacker = row.attacker_user_id === userId;
    const opponentIsBot = isAttacker && row.defender_bot_id !== null;
    const opponentName = isAttacker
      ? opponentIsBot
        ? nameByBotId.get(row.defender_bot_id as number) ?? "Bot farm"
        : nameByUserId.get(row.defender_user_id as string) ?? "Farmer"
      : nameByUserId.get(row.attacker_user_id) ?? "Farmer";

    return {
      id: row.id,
      role: isAttacker ? "attacker" : "defender",
      opponentName,
      opponentIsBot,
      attackerWon: row.attacker_won,
      ratingDelta: row.rating_delta,
      coinsLooted: row.coins_looted,
      tilesRaided: row.tiles_raided,
      animalKilled: row.animal_killed,
      createdAt: row.created_at,
    };
  });
}

/**
 * Ranked by pvp_rating (tier is always derived from it, never stored
 * separately - see pvpTierForRating). Bot farms never appear here - they
 * live in a separate table and aren't real competitors. Mirrors
 * getFarmLeaderboard's shape (top N + "my rank" if I'm not in it).
 */
export async function getPvpLeaderboard(
  userId: string
): Promise<{ entries: PvpLeaderboardEntry[]; myRank: number | null }> {
  const supabase = createServiceClient();

  const { data: topProfiles, error } = await supabase
    .from("pvp_profiles")
    .select("user_id, pvp_rating, created_at")
    .order("pvp_rating", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(PVP_LEADERBOARD_SIZE);
  if (error) throw error;

  const userIds = topProfiles.map((profile) => profile.user_id);
  const { data: users, error: usersError } = await supabase
    .from("users")
    .select("id, first_name, telegram_username")
    .in("id", userIds.length > 0 ? userIds : [EMPTY_UUID]);
  if (usersError) throw usersError;

  const userById = new Map(users.map((user) => [user.id, user]));
  const entries: PvpLeaderboardEntry[] = topProfiles.map((profile, index) => {
    const user = userById.get(profile.user_id);
    return {
      rank: index + 1,
      firstName: truncateName(user?.first_name || "Farmer"),
      username: user?.telegram_username ? truncateName(user.telegram_username) : null,
      rating: profile.pvp_rating,
      tier: pvpTierForRating(profile.pvp_rating),
      isMe: profile.user_id === userId,
    };
  });

  if (entries.some((entry) => entry.isMe)) {
    return { entries, myRank: null };
  }

  const { data: myProfile, error: myProfileError } = await supabase
    .from("pvp_profiles")
    .select("pvp_rating")
    .eq("user_id", userId)
    .maybeSingle();
  if (myProfileError) throw myProfileError;
  if (!myProfile) return { entries, myRank: null };

  const { count, error: countError } = await supabase
    .from("pvp_profiles")
    .select("user_id", { count: "exact", head: true })
    .gt("pvp_rating", myProfile.pvp_rating);
  if (countError) throw countError;

  return { entries, myRank: (count ?? 0) + 1 };
}
