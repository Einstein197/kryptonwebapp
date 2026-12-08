import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeDbMock } from "../../tests/supabase-mock";

const dbMock = vi.hoisted(() => ({ current: null as ReturnType<typeof makeDbMock> | null }));

vi.mock("../supabase/service", () => ({
  createServiceClient: () => dbMock.current,
}));

describe("requestAdReward", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("rejects reviving a tile that is not actually dead", async () => {
    dbMock.current = makeDbMock({
      farm_tiles: {
        data: { crop_id: "wheat", planted_at: new Date().toISOString(), watered_at: new Date().toISOString() },
        error: null,
      },
      crop_types: { data: { id: "wheat", grow_seconds: 30 }, error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "revive_tile", { tileIndex: 0 });

    expect(result).toEqual({ ok: false, reason: "tile_not_eligible" });
  });

  it("rejects reviving a tile that does not exist", async () => {
    dbMock.current = makeDbMock({ farm_tiles: { data: null, error: null } });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "revive_tile", { tileIndex: 0 });

    expect(result).toEqual({ ok: false, reason: "tile_not_found" });
  });

  it("accepts reviving a tile that is actually dead", async () => {
    dbMock.current = makeDbMock({
      farm_tiles: {
        data: { crop_id: "wheat", planted_at: new Date(Date.now() - 60_000).toISOString(), watered_at: null },
        error: null,
      },
      crop_types: { data: { id: "wheat", grow_seconds: 30 }, error: null },
      pending_ad_rewards: [
        { data: null, error: null }, // delete()
        { data: null, error: null }, // insert()
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "revive_tile", { tileIndex: 0 });

    expect(result).toEqual({ ok: true });
  });

  it("throws when the tile lookup errors", async () => {
    dbMock.current = makeDbMock({ farm_tiles: { data: null, error: { message: "boom" } } });
    const { requestAdReward } = await import("./ads");

    await expect(requestAdReward("user-1", 42, "revive_tile", { tileIndex: 0 })).rejects.toEqual({
      message: "boom",
    });
  });

  it("throws when the farm_states lookup errors", async () => {
    dbMock.current = makeDbMock({ farm_states: { data: null, error: { message: "boom" } } });
    const { requestAdReward } = await import("./ads");

    await expect(requestAdReward("user-1", 42, "refill_water", {})).rejects.toEqual({ message: "boom" });
  });

  it("throws when clearing a stale pending request errors", async () => {
    dbMock.current = makeDbMock({
      pending_ad_rewards: { data: null, error: { message: "boom" } },
    });
    const { requestAdReward } = await import("./ads");

    await expect(requestAdReward("user-1", 42, "earn_coins", {})).rejects.toEqual({ message: "boom" });
  });

  it("rejects refilling water that is already full", async () => {
    dbMock.current = makeDbMock({
      farm_states: { data: { water_amount: 20, water_capacity: 20 }, error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "refill_water", {});

    expect(result).toEqual({ ok: false, reason: "water_already_full" });
  });

  it("accepts refilling water that is not full", async () => {
    dbMock.current = makeDbMock({
      farm_states: { data: { water_amount: 5, water_capacity: 20 }, error: null },
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "refill_water", {});

    expect(result).toEqual({ ok: true });
  });

  it("maps a duplicate-pending-request error to a clean reason instead of throwing", async () => {
    dbMock.current = makeDbMock({
      pending_ad_rewards: [
        { data: null, error: null }, // delete()
        { data: null, error: { code: "23505", message: "duplicate" } }, // insert()
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "earn_coins", {});

    expect(result).toEqual({ ok: false, reason: "already_pending" });
  });

  it("rethrows a non-duplicate insert error instead of swallowing it", async () => {
    dbMock.current = makeDbMock({
      pending_ad_rewards: [
        { data: null, error: null }, // delete()
        { data: null, error: { code: "500", message: "db down" } }, // insert()
      ],
    });
    const { requestAdReward } = await import("./ads");

    await expect(requestAdReward("user-1", 42, "earn_coins", {})).rejects.toEqual({
      code: "500",
      message: "db down",
    });
  });

  it("earn_coins needs no eligibility check beyond recording the pending request", async () => {
    dbMock.current = makeDbMock({
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "earn_coins", {});

    expect(result).toEqual({ ok: true });
  });

  it("rejects instant-finishing an animal that was never fed", async () => {
    dbMock.current = makeDbMock({
      farm_animals: { data: { fed_at: null, ready_at: null }, error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "animal", animalId: 1 });

    expect(result).toEqual({ ok: false, reason: "animal_not_eligible" });
  });

  it("rejects instant-finishing an animal that does not exist", async () => {
    dbMock.current = makeDbMock({ farm_animals: { data: null, error: null } });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "animal", animalId: 1 });

    expect(result).toEqual({ ok: false, reason: "animal_not_found" });
  });

  it("accepts instant-finishing an animal that is currently feeding", async () => {
    dbMock.current = makeDbMock({
      farm_animals: {
        data: { fed_at: new Date().toISOString(), ready_at: new Date(Date.now() + 60_000).toISOString() },
        error: null,
      },
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "animal", animalId: 1 });

    expect(result).toEqual({ ok: true });
  });

  it("rejects instant-finishing a craft that does not exist", async () => {
    dbMock.current = makeDbMock({ farm_product_crafts: { data: null, error: null } });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "craft", animalTypeId: "chicken" });

    expect(result).toEqual({ ok: false, reason: "craft_not_found" });
  });

  it("rejects instant-finishing a craft that is already ready", async () => {
    dbMock.current = makeDbMock({
      farm_product_crafts: { data: { ready_at: new Date(Date.now() - 1000).toISOString() }, error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "craft", animalTypeId: "chicken" });

    expect(result).toEqual({ ok: false, reason: "craft_not_eligible" });
  });

  it("accepts instant-finishing a craft still in progress", async () => {
    dbMock.current = makeDbMock({
      farm_product_crafts: { data: { ready_at: new Date(Date.now() + 60_000).toISOString() }, error: null },
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "craft", animalTypeId: "chicken" });

    expect(result).toEqual({ ok: true });
  });

  it("rejects instant-finishing a fruit craft that does not exist", async () => {
    dbMock.current = makeDbMock({ farm_fruit_crafts: { data: null, error: null } });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "fruit_craft", treeTypeId: "apple" });

    expect(result).toEqual({ ok: false, reason: "craft_not_found" });
  });

  it("rejects instant-finishing a fruit craft that is already ready", async () => {
    dbMock.current = makeDbMock({
      farm_fruit_crafts: { data: { ready_at: new Date(Date.now() - 1000).toISOString() }, error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "fruit_craft", treeTypeId: "apple" });

    expect(result).toEqual({ ok: false, reason: "craft_not_eligible" });
  });

  it("accepts instant-finishing a fruit craft still in progress", async () => {
    dbMock.current = makeDbMock({
      farm_fruit_crafts: { data: { ready_at: new Date(Date.now() + 60_000).toISOString() }, error: null },
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "fruit_craft", treeTypeId: "apple" });

    expect(result).toEqual({ ok: true });
  });

  it("rejects instant-finishing all tiles when nothing is currently growing", async () => {
    dbMock.current = makeDbMock({
      farm_tiles: {
        data: [
          { crop_id: null, planted_at: null, watered_at: null },
          {
            crop_id: "wheat",
            planted_at: new Date(Date.now() - 120_000).toISOString(),
            watered_at: new Date().toISOString(),
          },
        ],
        error: null,
      },
      crop_types: { data: [{ id: "wheat", grow_seconds: 30 }], error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "all_tiles" });

    expect(result).toEqual({ ok: false, reason: "no_growing_tiles" });
  });

  it("accepts instant-finishing all tiles when at least one tile is growing", async () => {
    dbMock.current = makeDbMock({
      farm_tiles: {
        data: [{ crop_id: "wheat", planted_at: new Date().toISOString(), watered_at: null }],
        error: null,
      },
      crop_types: { data: [{ id: "wheat", grow_seconds: 30 }], error: null },
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "all_tiles" });

    expect(result).toEqual({ ok: true });
  });

  it("rejects instant-finishing a tree chop-down that does not exist", async () => {
    dbMock.current = makeDbMock({ farm_orchard_trees: { data: null, error: null } });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "tree_chop", treeId: 7 });

    expect(result).toEqual({ ok: false, reason: "tree_not_found" });
  });

  it("rejects instant-finishing a tree that is not actually being chopped down", async () => {
    dbMock.current = makeDbMock({
      farm_orchard_trees: { data: { id: 7, removal_started_at: null }, error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "tree_chop", treeId: 7 });

    expect(result).toEqual({ ok: false, reason: "tree_not_eligible" });
  });

  it("rejects instant-finishing a tree chop-down whose 1h window already elapsed", async () => {
    dbMock.current = makeDbMock({
      farm_orchard_trees: {
        data: { id: 7, removal_started_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() },
        error: null,
      },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "tree_chop", treeId: 7 });

    expect(result).toEqual({ ok: false, reason: "tree_not_eligible" });
  });

  it("accepts instant-finishing a tree chop-down still in its 1h window", async () => {
    dbMock.current = makeDbMock({
      farm_orchard_trees: {
        data: { id: 7, removal_started_at: new Date(Date.now() - 5 * 60 * 1000).toISOString() },
        error: null,
      },
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "instant_finish", { target: "tree_chop", treeId: 7 });

    expect(result).toEqual({ ok: true });
  });

  it("rejects doubling an unknown daily challenge", async () => {
    dbMock.current = makeDbMock({ daily_challenge_types: { data: null, error: null } });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "double_claim_reward", {
      kind: "daily_challenge",
      challengeId: "harvest_10",
    });

    expect(result).toEqual({ ok: false, reason: "challenge_not_found" });
  });

  it("rejects doubling a daily challenge that is not ready to claim", async () => {
    dbMock.current = makeDbMock({
      daily_challenge_types: { data: { target_value: 10 }, error: null },
      farm_daily_challenge_progress: { data: { progress: 4, claimed: false }, error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "double_claim_reward", {
      kind: "daily_challenge",
      challengeId: "harvest_10",
    });

    expect(result).toEqual({ ok: false, reason: "challenge_not_eligible" });
  });

  it("accepts doubling a daily challenge that is ready and unclaimed", async () => {
    dbMock.current = makeDbMock({
      daily_challenge_types: { data: { target_value: 10 }, error: null },
      farm_daily_challenge_progress: { data: { progress: 10, claimed: false }, error: null },
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "double_claim_reward", {
      kind: "daily_challenge",
      challengeId: "harvest_10",
    });

    expect(result).toEqual({ ok: true });
  });

  it("rejects doubling a milestone that was already claimed", async () => {
    dbMock.current = makeDbMock({
      farm_milestones_claimed: { data: { user_id: "user-1" }, error: null },
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "double_claim_reward", {
      kind: "milestone",
      milestoneId: "harvester_1",
    });

    expect(result).toEqual({ ok: false, reason: "already_claimed" });
  });

  it("accepts doubling a milestone that has not been claimed yet", async () => {
    dbMock.current = makeDbMock({
      farm_milestones_claimed: { data: null, error: null },
      pending_ad_rewards: [
        { data: null, error: null },
        { data: null, error: null },
      ],
    });
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "double_claim_reward", {
      kind: "milestone",
      milestoneId: "harvester_1",
    });

    expect(result).toEqual({ ok: true });
  });

  it("rejects an unknown double_claim_reward kind", async () => {
    dbMock.current = makeDbMock({});
    const { requestAdReward } = await import("./ads");

    const result = await requestAdReward("user-1", 42, "double_claim_reward", { kind: "something_else" });

    expect(result).toEqual({ ok: false, reason: "unknown_kind" });
  });
});

describe("grantFarmAdReward", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("forwards the telegram id and reward type to the RPC call", async () => {
    dbMock.current = makeDbMock({}, { grant_farm_ad_reward: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { grantFarmAdReward } = await import("./ads");

    const result = await grantFarmAdReward(42, "revive_tile");

    expect(result).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("grant_farm_ad_reward", {
      p_telegram_id: 42,
      p_reward_type: "revive_tile",
    });
  });

  it("throws when the RPC call errors", async () => {
    dbMock.current = makeDbMock({}, { grant_farm_ad_reward: { data: null, error: { message: "boom" } } });
    const { grantFarmAdReward } = await import("./ads");

    await expect(grantFarmAdReward(42, "revive_tile")).rejects.toEqual({ message: "boom" });
  });

  it("returns unknown_error when the RPC returns no row", async () => {
    dbMock.current = makeDbMock({}, { grant_farm_ad_reward: { data: [], error: null } });
    const { grantFarmAdReward } = await import("./ads");

    expect(await grantFarmAdReward(42, "revive_tile")).toEqual({ ok: false, reason: "unknown_error" });
  });
});

describe("getEarnCoinsWatchedToday", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("returns the consumed-today count", async () => {
    dbMock.current = makeDbMock({ pending_ad_rewards: { data: null, error: null, count: 3 } });
    const { getEarnCoinsWatchedToday } = await import("./ads");

    expect(await getEarnCoinsWatchedToday("user-1")).toBe(3);
  });

  it("defaults to 0 when count is null", async () => {
    dbMock.current = makeDbMock({ pending_ad_rewards: { data: null, error: null, count: null } });
    const { getEarnCoinsWatchedToday } = await import("./ads");

    expect(await getEarnCoinsWatchedToday("user-1")).toBe(0);
  });
});

describe("getInstantFinishAllWatchedToday", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("returns the consumed-today count", async () => {
    dbMock.current = makeDbMock({ pending_ad_rewards: { data: null, error: null, count: 2 } });
    const { getInstantFinishAllWatchedToday } = await import("./ads");

    expect(await getInstantFinishAllWatchedToday("user-1")).toBe(2);
  });

  it("defaults to 0 when count is null", async () => {
    dbMock.current = makeDbMock({ pending_ad_rewards: { data: null, error: null, count: null } });
    const { getInstantFinishAllWatchedToday } = await import("./ads");

    expect(await getInstantFinishAllWatchedToday("user-1")).toBe(0);
  });
});
