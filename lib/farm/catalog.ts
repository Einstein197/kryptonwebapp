import "server-only";
import { createServiceClient } from "../supabase/service";
import type { CropType, FeedType, AnimalType, VehicleType, ThemeType, TreeType } from "./types";

export async function getCropTypes(): Promise<CropType[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("crop_types").select("*").order("level_required");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    baseCostCoins: row.base_cost_coins,
    baseSellCoins: row.base_sell_coins,
    growSeconds: row.grow_seconds,
    xpReward: row.xp_reward,
    levelRequired: row.level_required,
    isGamble: row.is_gamble,
    witherChance: row.wither_chance,
  }));
}

export async function getCropType(cropId: string): Promise<CropType | null> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("crop_types").select("*").eq("id", cropId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    emoji: data.emoji,
    baseCostCoins: data.base_cost_coins,
    baseSellCoins: data.base_sell_coins,
    growSeconds: data.grow_seconds,
    xpReward: data.xp_reward,
    levelRequired: data.level_required,
    isGamble: data.is_gamble,
    witherChance: data.wither_chance,
  };
}

export async function getFeedTypes(): Promise<FeedType[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("feed_types").select("*").order("craft_cost_coins");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    craftCostCoins: row.craft_cost_coins,
    craftSeconds: row.craft_seconds,
    outputAmount: row.output_amount,
    animalProductsRequired: row.animal_products_required,
    recipeCropId: row.recipe_crop_id,
    recipeCropQuantity: row.recipe_crop_quantity,
  }));
}

export async function getVehicleTypes(): Promise<VehicleType[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("farm_vehicles").select("*").order("level_required");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    costCoins: row.cost_coins,
    cargoCapacity: row.cargo_capacity,
    levelRequired: row.level_required,
    cooldownSeconds: row.cooldown_seconds,
  }));
}

export async function getThemeTypes(): Promise<ThemeType[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("farm_themes").select("*").order("cost_coins");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    costCoins: row.cost_coins,
  }));
}

export async function getTreeTypes(): Promise<TreeType[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("tree_types").select("*").order("level_required");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    baseCostCoins: row.base_cost_coins,
    levelRequired: row.level_required,
    regrowSeconds: row.regrow_seconds,
    fruitSellCoins: row.fruit_sell_coins,
    xpReward: row.xp_reward,
    craftedProductName: row.crafted_product_name,
    craftedProductEmoji: row.crafted_product_emoji,
  }));
}

export async function getAnimalTypes(): Promise<AnimalType[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("animal_types").select("*").order("level_required");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    baseCostCoins: row.base_cost_coins,
    feedTypeId: row.feed_type_id,
    feedAmountPerCycle: row.feed_amount_per_cycle,
    cooldownSeconds: row.cooldown_seconds,
    productName: row.product_name,
    productSellCoins: row.product_sell_coins,
    levelRequired: row.level_required,
    craftedProductName: row.crafted_product_name,
    craftedProductEmoji: row.crafted_product_emoji,
    xpReward: row.xp_reward,
  }));
}
