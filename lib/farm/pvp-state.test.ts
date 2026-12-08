import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeDbMock } from "../../tests/supabase-mock";

const dbMock = vi.hoisted(() => ({ current: null as ReturnType<typeof makeDbMock> | null }));

vi.mock("../supabase/service", () => ({
  createServiceClient: () => dbMock.current,
}));

const BASE_PROFILE_ROW = {
  user_id: "user-1",
  pvp_rating: 1250,
  pvp_attack_energy: 3,
  pvp_attack_energy_updated_at: "2026-11-21T10:00:00.000Z",
  pvp_shielded_until: null,
  pvp_insurance_active: false,
  pvp_map_x: 42,
  pvp_map_y: 17,
  created_at: "2026-11-01T00:00:00.000Z",
  updated_at: "2026-11-21T10:00:00.000Z",
};

describe("findOrCreatePvpProfile", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("maps the accrued profile row, deriving tier from rating", async () => {
    dbMock.current = makeDbMock({}, { accrue_pvp_attack_energy: { data: BASE_PROFILE_ROW, error: null } });
    const { findOrCreatePvpProfile } = await import("./pvp-state");

    const profile = await findOrCreatePvpProfile("user-1");

    expect(profile).toEqual({
      rating: 1250,
      tier: 4, // Gold (1200-1599)
      attackEnergy: 3,
      attackEnergyUpdatedAt: "2026-11-21T10:00:00.000Z",
      shieldedUntil: null,
      insuranceActive: false,
    });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("accrue_pvp_attack_energy", { p_user_id: "user-1" });
  });

  it("throws when the RPC call errors", async () => {
    dbMock.current = makeDbMock({}, { accrue_pvp_attack_energy: { data: null, error: { message: "boom" } } });
    const { findOrCreatePvpProfile } = await import("./pvp-state");

    await expect(findOrCreatePvpProfile("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("getPvpUpgrades", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("marks owned upgrades and maps every field", async () => {
    dbMock.current = makeDbMock({
      pvp_upgrades: {
        data: [
          { id: "fence_1", category: "defense", name: "Fence I", emoji: "🧱", tier: 1, cost_coins: 300, bonus_type: "flat", bonus_value: 5, prerequisite_upgrade_id: null },
          { id: "fence_2", category: "defense", name: "Fence II", emoji: "🧱", tier: 2, cost_coins: 1200, bonus_type: "flat", bonus_value: 15, prerequisite_upgrade_id: "fence_1" },
        ],
        error: null,
      },
      farm_pvp_upgrades_owned: { data: [{ upgrade_id: "fence_1" }], error: null },
    });
    const { getPvpUpgrades } = await import("./pvp-state");

    const upgrades = await getPvpUpgrades("user-1");

    expect(upgrades).toEqual([
      {
        id: "fence_1",
        category: "defense",
        name: "Fence I",
        emoji: "🧱",
        tier: 1,
        costCoins: 300,
        bonusType: "flat",
        bonusValue: 5,
        prerequisiteUpgradeId: null,
        owned: true,
      },
      {
        id: "fence_2",
        category: "defense",
        name: "Fence II",
        emoji: "🧱",
        tier: 2,
        costCoins: 1200,
        bonusType: "flat",
        bonusValue: 15,
        prerequisiteUpgradeId: "fence_1",
        owned: false,
      },
    ]);
  });

  it("throws when the upgrades query errors", async () => {
    dbMock.current = makeDbMock({ pvp_upgrades: { data: null, error: { message: "boom" } } });
    const { getPvpUpgrades } = await import("./pvp-state");

    await expect(getPvpUpgrades("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("attackPvpTarget", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("passes a player defender through and maps the result row", async () => {
    dbMock.current = makeDbMock(
      {},
      {
        attack_pvp_target: {
          data: [
            {
              ok: true,
              reason: "ok",
              attacker_won: true,
              rating_delta: 18,
              new_rating: 1218,
              coins_looted: 120,
              xp_gained: 80,
              new_level: 12,
              tiles_raided: 2,
              animal_killed: false,
              attacker_energy: 2,
            },
          ],
          error: null,
        },
      }
    );
    const { attackPvpTarget } = await import("./pvp-state");

    const result = await attackPvpTarget("user-1", { defenderUserId: "user-2" });

    expect(dbMock.current.rpc).toHaveBeenCalledWith("attack_pvp_target", {
      p_attacker_user_id: "user-1",
      p_defender_user_id: "user-2",
      p_defender_bot_id: null,
    });
    expect(result).toEqual({
      ok: true,
      reason: "ok",
      attackerWon: true,
      ratingDelta: 18,
      newRating: 1218,
      coinsLooted: 120,
      xpGained: 80,
      newLevel: 12,
      tilesRaided: 2,
      animalKilled: false,
      attackerEnergy: 2,
    });
  });

  it("passes a bot defender through", async () => {
    dbMock.current = makeDbMock(
      {},
      {
        attack_pvp_target: {
          data: [
            {
              ok: false,
              reason: "target_shielded",
              attacker_won: null,
              rating_delta: null,
              new_rating: null,
              coins_looted: null,
              xp_gained: null,
              new_level: null,
              tiles_raided: null,
              animal_killed: null,
              attacker_energy: null,
            },
          ],
          error: null,
        },
      }
    );
    const { attackPvpTarget } = await import("./pvp-state");

    await attackPvpTarget("user-1", { defenderBotId: 7 });

    expect(dbMock.current.rpc).toHaveBeenCalledWith("attack_pvp_target", {
      p_attacker_user_id: "user-1",
      p_defender_user_id: null,
      p_defender_bot_id: 7,
    });
  });

  it("throws when the RPC call errors", async () => {
    dbMock.current = makeDbMock({}, { attack_pvp_target: { data: null, error: { message: "boom" } } });
    const { attackPvpTarget } = await import("./pvp-state");

    await expect(attackPvpTarget("user-1", { defenderBotId: 1 })).rejects.toEqual({ message: "boom" });
  });
});

describe("buyPvpUpgrade", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("maps the purchase result", async () => {
    dbMock.current = makeDbMock(
      {},
      { buy_pvp_upgrade: { data: [{ ok: true, reason: "ok", coins: 700 }], error: null } }
    );
    const { buyPvpUpgrade } = await import("./pvp-state");

    const result = await buyPvpUpgrade("user-1", "fence_1");

    expect(dbMock.current.rpc).toHaveBeenCalledWith("buy_pvp_upgrade", { p_user_id: "user-1", p_upgrade_id: "fence_1" });
    expect(result).toEqual({ ok: true, reason: "ok", coins: 700 });
  });

  it("throws when the RPC call errors", async () => {
    dbMock.current = makeDbMock({}, { buy_pvp_upgrade: { data: null, error: { message: "boom" } } });
    const { buyPvpUpgrade } = await import("./pvp-state");

    await expect(buyPvpUpgrade("user-1", "fence_1")).rejects.toEqual({ message: "boom" });
  });
});

describe("refreshPvpBotsIfDue", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("calls the lazy-rotation RPC with no args", async () => {
    dbMock.current = makeDbMock({}, { refresh_pvp_bots_if_due: { data: null, error: null } });
    const { refreshPvpBotsIfDue } = await import("./pvp-state");

    await refreshPvpBotsIfDue();

    expect(dbMock.current.rpc).toHaveBeenCalledWith("refresh_pvp_bots_if_due");
  });

  it("swallows the error when the RPC call fails - a stale rotation must never block the map read", async () => {
    dbMock.current = makeDbMock({}, { refresh_pvp_bots_if_due: { data: null, error: { message: "boom" } } });
    const { refreshPvpBotsIfDue } = await import("./pvp-state");

    await expect(refreshPvpBotsIfDue()).resolves.toBeUndefined();
  });
});
