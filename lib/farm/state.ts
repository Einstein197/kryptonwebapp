import "server-only";
import { createServiceClient } from "../supabase/service";
import { getTileStatus } from "./tile-status";
import { getCropTypes } from "./catalog";
import type {
  FarmState,
  FarmTileView,
  SiloEntry,
  OwnedAnimal,
  FeedStockEntry,
  AnimalProductEntry,
  ProductCraftEntry,
  DailyChallengeView,
  MilestoneView,
  BattlePassTierView,
  OwnedVehicleView,
  ExportOrderView,
  OwnedTree,
  FruitStockEntry,
  FruitCraftEntry,
} from "./types";
import type { Quality } from "./quality-roll";
import { FARM_AVATAR_EMOJIS, FARM_STARTING_COINS } from "./constants";

export async function findOrCreateFarmState(userId: string): Promise<FarmState> {
  const supabase = createServiceClient();

  const { data: existing, error: selectError } = await supabase
    .from("farm_states")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (selectError) throw selectError;

  if (existing) {
    // Only re-checks for accounts that predate this flag (default false) -
    // once checked, every later request for every player skips the extra
    // lookup below entirely.
    if (!existing.adsgram_demo_checked) await seedAdsgramReviewerDemoIfApplicable(userId);
    return toFarmState(existing);
  }

  const { data: created, error: insertError } = await supabase
    .from("farm_states")
    .insert({ user_id: userId, coins: FARM_STARTING_COINS })
    .select("*")
    .single();
  if (insertError) throw insertError;

  await seedAdsgramReviewerDemoIfApplicable(userId);

  return toFarmState(created);
}

const ADSGRAM_REVIEWER_USERNAME = "adsgramsupport";

/**
 * AdsGram's reviewer rejected the app once already for "no ad placement
 * could be found or verified in the app". Seeds this one reviewer
 * account with 2 fed chickens (5min cooldown, backdated so they're
 * almost ready) and 1 fed pig (30min cooldown, just fed) - no setup
 * needed on the reviewer's part, the Barn already has a live "Watch ad
 * to finish now" button on the pig the instant they open it.
 *
 * Runs for both a brand-new farm and an existing one (the reviewer
 * account was created before this shipped, so it needs to catch up on
 * their next login too) - always marks adsgram_demo_checked so it never
 * re-runs after this. Only fills target slots that are still empty, so
 * it's safe even if the account already owns something in slot 0-2.
 */
async function seedAdsgramReviewerDemoIfApplicable(userId: string): Promise<void> {
  const supabase = createServiceClient();
  const { data: user, error } = await supabase
    .from("users")
    .select("telegram_username")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;

  const { error: checkedError } = await supabase
    .from("farm_states")
    .update({ adsgram_demo_checked: true })
    .eq("user_id", userId);
  if (checkedError) throw checkedError;

  if (user?.telegram_username?.toLowerCase() !== ADSGRAM_REVIEWER_USERNAME) return;

  const { data: owned, error: ownedError } = await supabase.from("farm_animals").select("slot_index").eq("user_id", userId);
  if (ownedError) throw ownedError;
  const occupiedSlots = new Set((owned ?? []).map((row) => row.slot_index));

  const now = Date.now();
  const chickenCooldownMs = 300_000; // mirrors animal_types.chicken.cooldown_seconds
  const chickenElapsedMs = 240_000; // 80% in - "almost ready" without flipping before they look
  const chickenFedAt = new Date(now - chickenElapsedMs).toISOString();
  const chickenReadyAt = new Date(now - chickenElapsedMs + chickenCooldownMs).toISOString();
  const pigCooldownMs = 1_800_000; // mirrors animal_types.pig.cooldown_seconds
  const pigFedAt = new Date(now).toISOString();
  const pigReadyAt = new Date(now + pigCooldownMs).toISOString();

  const desiredAnimals = [
    { slot_index: 0, animal_type_id: "chicken", fed_at: chickenFedAt, ready_at: chickenReadyAt },
    { slot_index: 1, animal_type_id: "chicken", fed_at: chickenFedAt, ready_at: chickenReadyAt },
    { slot_index: 2, animal_type_id: "pig", fed_at: pigFedAt, ready_at: pigReadyAt },
  ].filter((animal) => !occupiedSlots.has(animal.slot_index));

  if (desiredAnimals.length === 0) return;

  const { error: insertError } = await supabase
    .from("farm_animals")
    .insert(desiredAnimals.map((animal) => ({ user_id: userId, ...animal })));
  if (insertError) throw insertError;
}

function toFarmState(row: {
  coins: number;
  xp: number;
  level: number;
  grid_size: number;
  water_amount: number;
  water_capacity: number;
  well_level: number;
  well_storage_level: number;
  well_last_collected_at: string;
  silo_capacity: number;
  has_seen_tutorial: boolean;
  avatar_emoji: string;
  lifetime_harvests: number;
  lifetime_animal_collects: number;
  lifetime_crafts_collected: number;
  lifetime_export_deliveries: number;
  lifetime_export_quantity: number;
  lifetime_fruit_collected: number;
  lifetime_fruit_crafted_collected: number;
  lifetime_market_trades_completed: number;
  has_golden_harvest: boolean;
  battle_pass_xp: number;
  theme_id: string;
}): FarmState {
  return {
    coins: row.coins,
    xp: row.xp,
    level: row.level,
    gridSize: row.grid_size,
    waterAmount: row.water_amount,
    waterCapacity: row.water_capacity,
    wellLevel: row.well_level,
    wellStorageLevel: row.well_storage_level,
    wellLastCollectedAt: row.well_last_collected_at,
    siloCapacity: row.silo_capacity,
    hasSeenTutorial: row.has_seen_tutorial,
    avatarEmoji: row.avatar_emoji,
    lifetimeHarvests: row.lifetime_harvests,
    lifetimeAnimalCollects: row.lifetime_animal_collects,
    lifetimeCraftsCollected: row.lifetime_crafts_collected,
    lifetimeExportDeliveries: row.lifetime_export_deliveries,
    lifetimeExportQuantity: row.lifetime_export_quantity,
    lifetimeFruitCollected: row.lifetime_fruit_collected,
    lifetimeFruitCraftedCollected: row.lifetime_fruit_crafted_collected,
    lifetimeMarketTradesCompleted: row.lifetime_market_trades_completed,
    hasGoldenHarvest: row.has_golden_harvest,
    battlePassXp: row.battle_pass_xp,
    themeId: row.theme_id,
  };
}

export async function markTutorialSeen(userId: string): Promise<void> {
  const supabase = createServiceClient();
  const { error } = await supabase.from("farm_states").update({ has_seen_tutorial: true }).eq("user_id", userId);
  if (error) throw error;
}

export async function setAvatarEmoji(userId: string, emoji: string): Promise<{ ok: boolean; reason: string }> {
  if (!(FARM_AVATAR_EMOJIS as readonly string[]).includes(emoji)) {
    return { ok: false, reason: "invalid_avatar" };
  }
  const supabase = createServiceClient();
  const { error } = await supabase.from("farm_states").update({ avatar_emoji: emoji }).eq("user_id", userId);
  if (error) throw error;
  return { ok: true, reason: "ok" };
}

/**
 * Tiles only have a DB row once something has been planted on them at
 * least once - an untouched tile has no row at all. gridSize is needed to
 * synthesize "empty" views for every slot that was never planted on.
 */
export async function getFarmTiles(userId: string, gridSize: number): Promise<FarmTileView[]> {
  const supabase = createServiceClient();
  const [{ data: tiles, error }, crops] = await Promise.all([
    supabase.from("farm_tiles").select("*").eq("user_id", userId),
    getCropTypes(),
  ]);
  if (error) throw error;

  const growSecondsByCropId = new Map(crops.map((crop) => [crop.id, crop.growSeconds]));
  const tilesByIndex = new Map(tiles.map((tile) => [tile.tile_index, tile]));

  const totalTiles = gridSize * gridSize;
  const result: FarmTileView[] = [];
  for (let tileIndex = 0; tileIndex < totalTiles; tileIndex++) {
    const tile = tilesByIndex.get(tileIndex);
    if (!tile) {
      result.push({ tileIndex, cropId: null, plantedAt: null, wateredAt: null, pvpLockedUntil: null, status: "empty" });
      continue;
    }
    const growSeconds = tile.crop_id ? (growSecondsByCropId.get(tile.crop_id) ?? 0) : 0;
    result.push({
      tileIndex,
      cropId: tile.crop_id,
      plantedAt: tile.planted_at,
      wateredAt: tile.watered_at,
      pvpLockedUntil: tile.pvp_locked_until,
      status: getTileStatus(
        { cropId: tile.crop_id, plantedAt: tile.planted_at, wateredAt: tile.watered_at, pvpLockedUntil: tile.pvp_locked_until },
        growSeconds
      ),
    });
  }
  return result;
}

export async function getFarmSilo(userId: string): Promise<SiloEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("farm_silo").select("*").eq("user_id", userId).gt("quantity", 0);
  if (error) throw error;
  return data.map((row) => ({ cropId: row.crop_id, quality: row.quality as Quality, quantity: row.quantity }));
}

export async function getFarmAnimals(userId: string): Promise<OwnedAnimal[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("farm_animals").select("*").eq("user_id", userId);
  if (error) throw error;
  const now = Date.now();
  return data.map((row) => ({
    id: row.id,
    slotIndex: row.slot_index,
    animalTypeId: row.animal_type_id,
    fedAt: row.fed_at,
    readyAt: row.ready_at,
    isReady: !!row.ready_at && new Date(row.ready_at).getTime() <= now,
  }));
}

export async function getFarmFeedStock(userId: string): Promise<FeedStockEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("farm_feed_stock").select("*").eq("user_id", userId).gt("quantity", 0);
  if (error) throw error;
  return data.map((row) => ({ feedTypeId: row.feed_type_id, quantity: row.quantity }));
}

export async function getFarmAnimalProducts(userId: string): Promise<AnimalProductEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("farm_animal_products")
    .select("*")
    .eq("user_id", userId)
    .gt("quantity", 0);
  if (error) throw error;
  return data.map((row) => ({ animalTypeId: row.animal_type_id, quantity: row.quantity }));
}

export async function getFarmCraftedProducts(userId: string): Promise<AnimalProductEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("farm_crafted_products")
    .select("*")
    .eq("user_id", userId)
    .gt("quantity", 0);
  if (error) throw error;
  return data.map((row) => ({ animalTypeId: row.animal_type_id, quantity: row.quantity }));
}

export async function getDailyChallenges(userId: string): Promise<DailyChallengeView[]> {
  const supabase = createServiceClient();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: types, error: typesError }, { data: progress, error: progressError }] = await Promise.all([
    supabase.from("daily_challenge_types").select("*").order("sort_order"),
    supabase
      .from("farm_daily_challenge_progress")
      .select("challenge_id, progress, claimed")
      .eq("user_id", userId)
      .eq("challenge_day", today),
  ]);
  if (typesError) throw typesError;
  if (progressError) throw progressError;

  const progressByChallengeId = new Map(progress.map((row) => [row.challenge_id, row]));
  return types.map((type) => {
    const row = progressByChallengeId.get(type.id);
    return {
      id: type.id,
      name: type.name,
      emoji: type.emoji,
      targetType: type.target_type,
      targetValue: type.target_value,
      rewardCoins: type.reward_coins,
      rewardXp: type.reward_xp,
      progress: row?.progress ?? 0,
      claimed: row?.claimed ?? false,
    };
  });
}

/**
 * currentValue per track mirrors claim_milestone()'s own target_type
 * switch (kept in sync manually) - this is for display/progress only,
 * the SQL function re-checks the real value at claim time.
 */
export async function getMilestones(
  userId: string,
  farm: FarmState,
  ownedAnimalTypeCount: number,
  totalAnimalTypeCount: number,
  ownedVehicleId: string | null
): Promise<MilestoneView[]> {
  const supabase = createServiceClient();
  const [{ data: milestones, error: milestonesError }, { data: claimed, error: claimedError }] = await Promise.all([
    supabase.from("milestones").select("*").order("track").order("tier"),
    supabase.from("farm_milestones_claimed").select("milestone_id").eq("user_id", userId),
  ]);
  if (milestonesError) throw milestonesError;
  if (claimedError) throw claimedError;

  const claimedIds = new Set(claimed.map((row) => row.milestone_id));
  const vehicleTier = ownedVehicleId === "truck" ? 3 : ownedVehicleId === "mini_truck" ? 2 : ownedVehicleId === "saveiro" ? 1 : 0;
  const currentValueByTargetType: Record<string, number> = {
    lifetime_harvests: farm.lifetimeHarvests,
    lifetime_animal_collects: farm.lifetimeAnimalCollects,
    lifetime_crafts_collected: farm.lifetimeCraftsCollected,
    level: farm.level,
    grid_size: farm.gridSize,
    well_level: farm.wellLevel,
    golden_harvest: farm.hasGoldenHarvest ? 1 : 0,
    own_all_animals: ownedAnimalTypeCount >= totalAnimalTypeCount ? 1 : 0,
    vehicle_tier: vehicleTier,
    lifetime_export_deliveries: farm.lifetimeExportDeliveries,
    lifetime_export_quantity: farm.lifetimeExportQuantity,
    lifetime_fruit_collected: farm.lifetimeFruitCollected,
    lifetime_fruit_crafted_collected: farm.lifetimeFruitCraftedCollected,
    lifetime_market_trades_completed: farm.lifetimeMarketTradesCompleted,
  };

  return milestones.map((milestone) => ({
    id: milestone.id,
    track: milestone.track,
    tier: milestone.tier,
    name: milestone.name,
    emoji: milestone.emoji,
    targetType: milestone.target_type,
    targetValue: milestone.target_value,
    rewardCoins: milestone.reward_coins,
    currentValue: currentValueByTargetType[milestone.target_type] ?? 0,
    claimed: claimedIds.has(milestone.id),
  }));
}

export async function getBattlePassTiers(userId: string): Promise<BattlePassTierView[]> {
  const supabase = createServiceClient();
  const [{ data: tiers, error: tiersError }, { data: claims, error: claimsError }] = await Promise.all([
    supabase.from("battle_pass_tiers").select("*").order("tier"),
    supabase.from("farm_battle_pass_claims").select("tier, claimed_free, claimed_premium").eq("user_id", userId),
  ]);
  if (tiersError) throw tiersError;
  if (claimsError) throw claimsError;

  const claimByTier = new Map(claims.map((row) => [row.tier, row]));
  return tiers.map((tier) => {
    const claim = claimByTier.get(tier.tier);
    return {
      tier: tier.tier,
      xpRequired: tier.xp_required,
      freeRewardCoins: tier.free_reward_coins,
      premiumRewardCoins: tier.premium_reward_coins,
      claimedFree: claim?.claimed_free ?? false,
      claimedPremium: claim?.claimed_premium ?? false,
    };
  });
}

export async function isBattlePassActive(userId: string): Promise<boolean> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("battle_pass_subscriptions")
    .select("status, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.status !== "active" || !data.current_period_end) return false;
  return new Date(data.current_period_end).getTime() > Date.now();
}

export async function getOwnedThemeIds(userId: string): Promise<string[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("farm_owned_themes").select("theme_id").eq("user_id", userId);
  if (error) throw error;
  return data.map((row) => row.theme_id);
}

export async function getOwnedVehicle(userId: string): Promise<OwnedVehicleView | null> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("farm_owned_vehicles")
    .select("vehicle_id, last_contributed_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data ? { vehicleId: data.vehicle_id, lastContributedAt: data.last_contributed_at } : null;
}

/**
 * Lazily closes/reopens the single global order if it's past closes_at -
 * same "roll over on next read" idiom collect_well_water already uses
 * for its own lazy accrual, just applied to shared state instead of
 * per-user state.
 */
export async function getCurrentExportOrder(userId: string): Promise<ExportOrderView | null> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("get_current_export_order");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : null;
  if (!row || row.id === null) return null;

  const { data: contribution, error: contributionError } = await supabase
    .from("export_contributions")
    .select("quantity")
    .eq("order_id", row.id)
    .eq("user_id", userId)
    .maybeSingle();
  if (contributionError) throw contributionError;

  return {
    id: row.id,
    countryName: row.country_name!,
    cropId: row.crop_id!,
    targetQuantity: row.target_quantity!,
    totalContributed: row.total_contributed!,
    closesAt: row.closes_at!,
    myContribution: contribution?.quantity ?? 0,
  };
}

/**
 * Lazily deletes any tree whose 1h chop-down window has elapsed - same
 * "roll over on next read" idiom collect_well_water/get_current_export_order
 * already use - so a chopped slot frees up without a background worker.
 */
export async function getFarmOrchardTrees(userId: string): Promise<OwnedTree[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("get_farm_orchard_trees", { p_user_id: userId });
  if (error) throw error;
  const now = Date.now();
  return (data ?? []).map((row) => ({
    id: row.id,
    slotIndex: row.slot_index,
    treeTypeId: row.tree_type_id,
    plantedAt: row.planted_at,
    readyAt: row.ready_at,
    isReady: !row.removal_started_at && new Date(row.ready_at).getTime() <= now,
    removalStartedAt: row.removal_started_at,
    removalReadyAt: row.removal_started_at
      ? new Date(new Date(row.removal_started_at).getTime() + 3600_000).toISOString()
      : null,
  }));
}

export async function getFarmFruitStock(userId: string): Promise<FruitStockEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("farm_fruit_stock")
    .select("*")
    .eq("user_id", userId)
    .gt("quantity", 0);
  if (error) throw error;
  return data.map((row) => ({ treeTypeId: row.tree_type_id, quantity: row.quantity }));
}

export async function getFarmFruitCrafts(userId: string): Promise<FruitCraftEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("farm_fruit_crafts").select("*").eq("user_id", userId);
  if (error) throw error;
  return data.map((row) => ({
    treeTypeId: row.tree_type_id,
    startedAt: row.started_at,
    readyAt: row.ready_at,
  }));
}

export async function getFarmCraftedFruitProducts(userId: string): Promise<FruitStockEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("farm_crafted_fruit_products")
    .select("*")
    .eq("user_id", userId)
    .gt("quantity", 0);
  if (error) throw error;
  return data.map((row) => ({ treeTypeId: row.tree_type_id, quantity: row.quantity }));
}

export async function getFarmProductCrafts(userId: string): Promise<ProductCraftEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("farm_product_crafts").select("*").eq("user_id", userId);
  if (error) throw error;
  return data.map((row) => ({
    animalTypeId: row.animal_type_id,
    startedAt: row.started_at,
    readyAt: row.ready_at,
  }));
}
