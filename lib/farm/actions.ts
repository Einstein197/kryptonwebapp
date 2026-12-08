import "server-only";
import { createServiceClient } from "../supabase/service";

type ActionResult = { ok: boolean; reason: string };

function firstRow<T>(data: T[] | null): T | null {
  return Array.isArray(data) && data.length > 0 ? data[0] : null;
}

export async function plantTile(userId: string, tileIndex: number, cropId: string): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("plant_tile", {
    p_user_id: userId,
    p_tile_index: tileIndex,
    p_crop_id: cropId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export async function clearTile(userId: string, tileIndex: number): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("clear_tile", { p_user_id: userId, p_tile_index: tileIndex });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export async function waterTile(userId: string, tileIndex: number): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("water_tile", { p_user_id: userId, p_tile_index: tileIndex });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export interface CancelTileResult extends ActionResult {
  refundCoins: number | null;
}

export async function cancelTile(userId: string, tileIndex: number): Promise<CancelTileResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("cancel_tile", { p_user_id: userId, p_tile_index: tileIndex });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", refundCoins: null };
  return { ok: row.ok, reason: row.reason, refundCoins: row.refund_coins };
}

export interface HarvestResult extends ActionResult {
  quality: string | null;
  coins: number | null;
  xp: number | null;
  level: number | null;
}

export async function harvestTile(userId: string, tileIndex: number): Promise<HarvestResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("harvest_tile", { p_user_id: userId, p_tile_index: tileIndex });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", quality: null, coins: null, xp: null, level: null };
}

export interface HarvestAllResult extends ActionResult {
  harvestedCount: number | null;
  xp: number | null;
  level: number | null;
}

export async function harvestAllTiles(userId: string): Promise<HarvestAllResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("harvest_all_tiles", { p_user_id: userId });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", harvestedCount: null, xp: null, level: null };
  return { ok: row.ok, reason: row.reason, harvestedCount: row.harvested_count, xp: row.xp, level: row.level };
}

export interface PlantAllResult extends ActionResult {
  plantedCount: number | null;
  wateredCount: number | null;
}

export async function plantAllTiles(
  userId: string,
  cropId: string,
  maxQuantity?: number
): Promise<PlantAllResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("plant_all_tiles", {
    p_user_id: userId,
    p_crop_id: cropId,
    p_max_quantity: maxQuantity ?? null,
  });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", plantedCount: null, wateredCount: null };
  return { ok: row.ok, reason: row.reason, plantedCount: row.planted_count, wateredCount: row.watered_count };
}

export interface WaterAllResult extends ActionResult {
  wateredCount: number | null;
}

export async function waterAllTiles(userId: string): Promise<WaterAllResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("water_all_tiles", { p_user_id: userId });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", wateredCount: null };
  return { ok: row.ok, reason: row.reason, wateredCount: row.watered_count };
}

export interface SellResult extends ActionResult {
  coins: number | null;
}

export async function sellCrops(
  userId: string,
  cropId: string,
  quality: string,
  quantity: number
): Promise<SellResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("sell_crops", {
    p_user_id: userId,
    p_crop_id: cropId,
    p_quality: quality,
    p_quantity: quantity,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null };
}

export interface ExpandGridResult extends ActionResult {
  gridSize: number | null;
}

export async function expandGrid(userId: string): Promise<ExpandGridResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("expand_grid", { p_user_id: userId });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", gridSize: null };
  return { ok: row.ok, reason: row.reason, gridSize: row.grid_size };
}

export interface CollectWellResult extends ActionResult {
  waterAmount: number | null;
}

export async function collectWellWater(userId: string): Promise<CollectWellResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("collect_well_water", { p_user_id: userId });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", waterAmount: null };
  return { ok: row.ok, reason: row.reason, waterAmount: row.water_amount };
}

export interface BuyWaterResult extends ActionResult {
  waterAmount: number | null;
}

export async function buyWater(userId: string, quantity: number): Promise<BuyWaterResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("buy_water", { p_user_id: userId, p_quantity: quantity });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", waterAmount: null };
  return { ok: row.ok, reason: row.reason, waterAmount: row.water_amount };
}

export interface UpgradeWellResult extends ActionResult {
  wellLevel: number | null;
}

export async function upgradeWell(userId: string): Promise<UpgradeWellResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("upgrade_well", { p_user_id: userId });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", wellLevel: null };
  return { ok: row.ok, reason: row.reason, wellLevel: row.well_level };
}

export interface UpgradeWellStorageResult extends ActionResult {
  wellStorageLevel: number | null;
  waterCapacity: number | null;
}

export async function upgradeWellStorage(userId: string): Promise<UpgradeWellStorageResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("upgrade_well_storage", { p_user_id: userId });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", wellStorageLevel: null, waterCapacity: null };
  return { ok: row.ok, reason: row.reason, wellStorageLevel: row.well_storage_level, waterCapacity: row.water_capacity };
}

export async function buyAnimal(userId: string, slotIndex: number, animalTypeId: string): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("buy_animal", {
    p_user_id: userId,
    p_slot_index: slotIndex,
    p_animal_type_id: animalTypeId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export async function feedAnimal(userId: string, animalId: number, usePremium = false): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("feed_animal", {
    p_user_id: userId,
    p_animal_id: animalId,
    p_use_premium: usePremium,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export interface CollectAnimalResult extends ActionResult {
  coins: number | null;
  xp: number | null;
  level: number | null;
}

export async function collectAnimal(userId: string, animalId: number, keep = false): Promise<CollectAnimalResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("collect_animal", {
    p_user_id: userId,
    p_animal_id: animalId,
    p_keep: keep,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null, xp: null, level: null };
}

export interface SellAnimalResult extends ActionResult {
  coins: number | null;
}

export async function sellAnimal(userId: string, animalId: number): Promise<SellAnimalResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("sell_animal", {
    p_user_id: userId,
    p_animal_id: animalId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null };
}

export async function startProductCraft(userId: string, animalTypeId: string): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("start_product_craft", {
    p_user_id: userId,
    p_animal_type_id: animalTypeId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export interface CollectProductCraftResult extends ActionResult {
  xp: number | null;
  level: number | null;
}

export async function collectProductCraft(userId: string, animalTypeId: string): Promise<CollectProductCraftResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("collect_product_craft", {
    p_user_id: userId,
    p_animal_type_id: animalTypeId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", xp: null, level: null };
}

export interface SellCraftedProductResult extends ActionResult {
  coins: number | null;
}

export async function sellCraftedProduct(
  userId: string,
  animalTypeId: string,
  quantity: number
): Promise<SellCraftedProductResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("sell_crafted_product", {
    p_user_id: userId,
    p_animal_type_id: animalTypeId,
    p_quantity: quantity,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null };
}

export async function startFruitCraft(userId: string, treeTypeId: string): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("start_fruit_craft", {
    p_user_id: userId,
    p_tree_type_id: treeTypeId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export interface CollectFruitCraftResult extends ActionResult {
  xp: number | null;
  level: number | null;
}

export async function collectFruitCraft(userId: string, treeTypeId: string): Promise<CollectFruitCraftResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("collect_fruit_craft", {
    p_user_id: userId,
    p_tree_type_id: treeTypeId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", xp: null, level: null };
}

export interface SellCraftedFruitProductResult extends ActionResult {
  coins: number | null;
}

export async function sellCraftedFruitProduct(
  userId: string,
  treeTypeId: string,
  quantity: number
): Promise<SellCraftedFruitProductResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("sell_crafted_fruit_product", {
    p_user_id: userId,
    p_tree_type_id: treeTypeId,
    p_quantity: quantity,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null };
}

export async function craftFeed(userId: string, feedTypeId: string, quantity: number): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("craft_feed", {
    p_user_id: userId,
    p_feed_type_id: feedTypeId,
    p_quantity: quantity,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export interface ClaimDailyChallengeResult extends ActionResult {
  coins: number | null;
  xp: number | null;
  level: number | null;
}

export async function claimDailyChallenge(userId: string, challengeId: string): Promise<ClaimDailyChallengeResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("claim_daily_challenge", {
    p_user_id: userId,
    p_challenge_id: challengeId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null, xp: null, level: null };
}

export interface ClaimMilestoneResult extends ActionResult {
  coins: number | null;
}

export async function claimMilestone(userId: string, milestoneId: string): Promise<ClaimMilestoneResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("claim_milestone", {
    p_user_id: userId,
    p_milestone_id: milestoneId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null };
}

export interface ClaimBattlePassTierResult extends ActionResult {
  coins: number | null;
}

export async function claimBattlePassTier(userId: string, tier: number): Promise<ClaimBattlePassTierResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("claim_battle_pass_tier", { p_user_id: userId, p_tier: tier });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null };
}

export interface MarketItemInput {
  kind: string;
  itemId: string | null;
  quality: string | null;
  quantity: number;
}

export interface CreateMarketOfferResult extends ActionResult {
  offerId: number | null;
}

export async function createMarketOffer(
  userId: string,
  give: MarketItemInput,
  want: MarketItemInput
): Promise<CreateMarketOfferResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("create_market_offer", {
    p_user_id: userId,
    p_give_item_kind: give.kind,
    p_give_item_id: give.itemId,
    p_give_quality: give.quality,
    p_give_quantity: give.quantity,
    p_want_item_kind: want.kind,
    p_want_item_id: want.itemId,
    p_want_quality: want.quality,
    p_want_quantity: want.quantity,
  });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", offerId: null };
  return { ok: row.ok, reason: row.reason, offerId: row.offer_id };
}

export async function buyTree(userId: string, slotIndex: number, treeTypeId: string): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("buy_tree", {
    p_user_id: userId,
    p_slot_index: slotIndex,
    p_tree_type_id: treeTypeId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export interface CollectTreeResult extends ActionResult {
  xp: number | null;
  level: number | null;
}

export async function collectTree(userId: string, treeId: number): Promise<CollectTreeResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("collect_tree", { p_user_id: userId, p_tree_id: treeId });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", xp: null, level: null };
}

export interface ChopTreeResult extends ActionResult {
  removalReadyAt: string | null;
}

export async function chopTree(userId: string, treeId: number): Promise<ChopTreeResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("chop_tree", { p_user_id: userId, p_tree_id: treeId });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", removalReadyAt: null };
  return { ok: row.ok, reason: row.reason, removalReadyAt: row.removal_ready_at };
}

export interface SellFruitResult extends ActionResult {
  coins: number | null;
}

export async function sellFruit(userId: string, treeTypeId: string, quantity: number): Promise<SellFruitResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("sell_fruit", {
    p_user_id: userId,
    p_tree_type_id: treeTypeId,
    p_quantity: quantity,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error", coins: null };
}

export async function buyTheme(userId: string, themeId: string): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("buy_theme", { p_user_id: userId, p_theme_id: themeId });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export async function setFarmTheme(userId: string, themeId: string): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("set_farm_theme", { p_user_id: userId, p_theme_id: themeId });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export async function buyVehicle(userId: string, vehicleId: string): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("buy_vehicle", { p_user_id: userId, p_vehicle_id: vehicleId });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export interface ContributeToExportOrderResult extends ActionResult {
  rewardedCoins: number | null;
  rewardedXp: number | null;
  level: number | null;
}

export async function contributeToExportOrder(
  userId: string,
  quality: string,
  quantity: number
): Promise<ContributeToExportOrderResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("contribute_to_export_order", {
    p_user_id: userId,
    p_quality: quality,
    p_quantity: quantity,
  });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) return { ok: false, reason: "unknown_error", rewardedCoins: null, rewardedXp: null, level: null };
  return {
    ok: row.ok,
    reason: row.reason,
    rewardedCoins: row.rewarded_coins,
    rewardedXp: row.rewarded_xp,
    level: row.level,
  };
}

export async function cancelMarketOffer(userId: string, offerId: number): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("cancel_market_offer", {
    p_user_id: userId,
    p_offer_id: offerId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}

export async function acceptMarketOffer(userId: string, offerId: number): Promise<ActionResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("accept_market_offer", {
    p_user_id: userId,
    p_offer_id: offerId,
  });
  if (error) throw error;
  return firstRow(data) ?? { ok: false, reason: "unknown_error" };
}
