import "server-only";
import { createServiceClient } from "../supabase/service";
import { getTileStatus } from "./tile-status";
import { getCropType, getCropTypes } from "./catalog";
import type { AdRewardType } from "../ads-config";

export type RequestAdRewardResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "tile_not_found"
        | "tile_not_eligible"
        | "no_growing_tiles"
        | "animal_not_found"
        | "animal_not_eligible"
        | "craft_not_found"
        | "craft_not_eligible"
        | "tree_not_found"
        | "tree_not_eligible"
        | "water_already_full"
        | "challenge_not_found"
        | "challenge_not_eligible"
        | "already_claimed"
        | "unknown_kind"
        | "already_pending";
    };

/**
 * Re-validates eligibility and records a short-lived "pending" row before
 * the client shows the ad. The confirm step that follows only ever carries
 * the reward `type`, never the original payload, so this pending row is how
 * it later resolves "which tile" / "which action".
 */
export async function requestAdReward(
  userId: string,
  telegramId: number,
  rewardType: AdRewardType,
  payload: Record<string, unknown> = {}
): Promise<RequestAdRewardResult> {
  const supabase = createServiceClient();

  if (rewardType === "revive_tile" || (rewardType === "instant_finish" && (payload.target ?? "tile") === "tile")) {
    const tileIndex = Number(payload.tileIndex);
    const { data: tile, error } = await supabase
      .from("farm_tiles")
      .select("*")
      .eq("user_id", userId)
      .eq("tile_index", tileIndex)
      .maybeSingle();
    if (error) throw error;
    if (!tile || !tile.crop_id) return { ok: false, reason: "tile_not_found" };

    const crop = await getCropType(tile.crop_id);
    const status = getTileStatus(
      { cropId: tile.crop_id, plantedAt: tile.planted_at, wateredAt: tile.watered_at },
      crop?.growSeconds ?? 0
    );
    const expectedStatus = rewardType === "revive_tile" ? "dead" : "growing";
    if (status !== expectedStatus) return { ok: false, reason: "tile_not_eligible" };
  }

  if (rewardType === "instant_finish" && payload.target === "animal") {
    const animalId = Number(payload.animalId);
    const { data: animal, error } = await supabase
      .from("farm_animals")
      .select("fed_at, ready_at")
      .eq("id", animalId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!animal) return { ok: false, reason: "animal_not_found" };
    if (!animal.fed_at || !animal.ready_at || new Date(animal.ready_at) <= new Date()) {
      return { ok: false, reason: "animal_not_eligible" };
    }
  }

  if (rewardType === "instant_finish" && payload.target === "craft") {
    const animalTypeId = String(payload.animalTypeId ?? "");
    const { data: craft, error } = await supabase
      .from("farm_product_crafts")
      .select("ready_at")
      .eq("user_id", userId)
      .eq("animal_type_id", animalTypeId)
      .maybeSingle();
    if (error) throw error;
    if (!craft) return { ok: false, reason: "craft_not_found" };
    if (new Date(craft.ready_at) <= new Date()) return { ok: false, reason: "craft_not_eligible" };
  }

  if (rewardType === "instant_finish" && payload.target === "fruit_craft") {
    const treeTypeId = String(payload.treeTypeId ?? "");
    const { data: craft, error } = await supabase
      .from("farm_fruit_crafts")
      .select("ready_at")
      .eq("user_id", userId)
      .eq("tree_type_id", treeTypeId)
      .maybeSingle();
    if (error) throw error;
    if (!craft) return { ok: false, reason: "craft_not_found" };
    if (new Date(craft.ready_at) <= new Date()) return { ok: false, reason: "craft_not_eligible" };
  }

  if (rewardType === "instant_finish" && payload.target === "all_tiles") {
    const { data: tiles, error } = await supabase.from("farm_tiles").select("crop_id, planted_at, watered_at").eq("user_id", userId);
    if (error) throw error;
    const cropTypes = await getCropTypes();
    const growSecondsById = new Map(cropTypes.map((c) => [c.id, c.growSeconds]));
    const hasGrowingTile = (tiles ?? []).some(
      (tile) =>
        getTileStatus(
          { cropId: tile.crop_id, plantedAt: tile.planted_at, wateredAt: tile.watered_at },
          tile.crop_id ? (growSecondsById.get(tile.crop_id) ?? 0) : 0
        ) === "growing"
    );
    if (!hasGrowingTile) return { ok: false, reason: "no_growing_tiles" };
  }

  if (rewardType === "instant_finish" && payload.target === "tree_chop") {
    const treeId = Number(payload.treeId);
    const { data: tree, error } = await supabase
      .from("farm_orchard_trees")
      .select("id, removal_started_at")
      .eq("id", treeId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!tree) return { ok: false, reason: "tree_not_found" };
    const removalStartedAt = tree.removal_started_at ? new Date(tree.removal_started_at) : null;
    const removalDone = !removalStartedAt || Date.now() - removalStartedAt.getTime() >= 60 * 60 * 1000;
    if (removalDone) return { ok: false, reason: "tree_not_eligible" };
  }

  if (rewardType === "refill_water") {
    const { data: farm, error } = await supabase
      .from("farm_states")
      .select("water_amount, water_capacity")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (farm && farm.water_amount >= farm.water_capacity) {
      return { ok: false, reason: "water_already_full" };
    }
  }

  if (rewardType === "double_claim_reward") {
    const kind = payload.kind;
    if (kind === "daily_challenge") {
      const challengeId = String(payload.challengeId ?? "");
      const { data: challenge, error: challengeError } = await supabase
        .from("daily_challenge_types")
        .select("target_value")
        .eq("id", challengeId)
        .maybeSingle();
      if (challengeError) throw challengeError;
      if (!challenge) return { ok: false, reason: "challenge_not_found" };

      const today = new Date().toISOString().slice(0, 10);
      const { data: progressRow, error: progressError } = await supabase
        .from("farm_daily_challenge_progress")
        .select("progress, claimed")
        .eq("user_id", userId)
        .eq("challenge_id", challengeId)
        .eq("challenge_day", today)
        .maybeSingle();
      if (progressError) throw progressError;
      if (!progressRow || progressRow.claimed || progressRow.progress < challenge.target_value) {
        return { ok: false, reason: "challenge_not_eligible" };
      }
    } else if (kind === "milestone") {
      const milestoneId = String(payload.milestoneId ?? "");
      const { data: already, error: alreadyError } = await supabase
        .from("farm_milestones_claimed")
        .select("user_id")
        .eq("user_id", userId)
        .eq("milestone_id", milestoneId)
        .maybeSingle();
      if (alreadyError) throw alreadyError;
      if (already) return { ok: false, reason: "already_claimed" };
    } else {
      return { ok: false, reason: "unknown_kind" };
    }
  }

  // Clear any stale pending request of the same type before inserting the
  // new one - the table only allows one *pending* row per (user, type).
  const { error: deleteError } = await supabase
    .from("pending_ad_rewards")
    .delete()
    .eq("user_id", userId)
    .eq("reward_type", rewardType)
    .eq("status", "pending");
  if (deleteError) throw deleteError;

  const { error: insertError } = await supabase.from("pending_ad_rewards").insert({
    user_id: userId,
    telegram_id: telegramId,
    reward_type: rewardType,
    payload,
  });
  if (insertError) {
    if (insertError.code === "23505") return { ok: false, reason: "already_pending" };
    throw insertError;
  }

  return { ok: true };
}

export async function getEarnCoinsWatchedToday(userId: string): Promise<number> {
  const supabase = createServiceClient();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const { count, error } = await supabase
    .from("pending_ad_rewards")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("reward_type", "earn_coins")
    .eq("status", "consumed")
    .gte("consumed_at", startOfDay.toISOString());

  if (error) throw error;
  return count ?? 0;
}

export async function getInstantFinishAllWatchedToday(userId: string): Promise<number> {
  const supabase = createServiceClient();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const { count, error } = await supabase
    .from("pending_ad_rewards")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("reward_type", "instant_finish")
    .eq("status", "consumed")
    .eq("payload->>target", "all_tiles")
    .gte("consumed_at", startOfDay.toISOString());

  if (error) throw error;
  return count ?? 0;
}

export interface GrantFarmAdRewardResult {
  ok: boolean;
  reason: string;
}

export async function grantFarmAdReward(telegramId: number, rewardType: string): Promise<GrantFarmAdRewardResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("grant_farm_ad_reward", {
    p_telegram_id: telegramId,
    p_reward_type: rewardType,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : null;
  return row ?? { ok: false, reason: "unknown_error" };
}
