import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeDbMock } from "../../tests/supabase-mock";

const dbMock = vi.hoisted(() => ({ current: null as ReturnType<typeof makeDbMock> | null }));

vi.mock("../supabase/service", () => ({
  createServiceClient: () => dbMock.current,
}));

const BASE_FARM_ROW = {
  coins: 150,
  xp: 0,
  level: 1,
  grid_size: 3,
  water_amount: 100,
  water_capacity: 100,
  well_level: 1,
  well_storage_level: 1,
  well_last_collected_at: new Date().toISOString(),
  silo_capacity: 100,
  has_seen_tutorial: false,
  avatar_emoji: "🧑‍🌾",
  lifetime_harvests: 0,
  lifetime_animal_collects: 0,
  lifetime_crafts_collected: 0,
  lifetime_export_deliveries: 0,
  lifetime_export_quantity: 0,
  lifetime_fruit_collected: 0,
  lifetime_fruit_crafted_collected: 0,
  lifetime_market_trades_completed: 0,
  has_golden_harvest: false,
  battle_pass_xp: 0,
  theme_id: "classic",
};

const BASE_FARM_STATE = {
  coins: 150,
  xp: 0,
  level: 1,
  gridSize: 3,
  waterAmount: 100,
  waterCapacity: 100,
  wellLevel: 1,
  wellStorageLevel: 1,
  wellLastCollectedAt: new Date().toISOString(),
  siloCapacity: 100,
  hasSeenTutorial: false,
  avatarEmoji: "🧑‍🌾",
  lifetimeHarvests: 0,
  lifetimeAnimalCollects: 0,
  lifetimeCraftsCollected: 0,
  lifetimeExportDeliveries: 7,
  lifetimeExportQuantity: 3500,
  lifetimeFruitCollected: 12,
  lifetimeFruitCraftedCollected: 4,
  lifetimeMarketTradesCompleted: 9,
  hasGoldenHarvest: false,
  battlePassXp: 0,
  themeId: "classic",
};

function findInsertChain(table: string) {
  const fromCalls = dbMock.current!.from.mock.calls;
  const indices = fromCalls
    .map(([calledTable]: [string], i: number) => (calledTable === table ? i : -1))
    .filter((i: number) => i >= 0);
  return indices
    .map((i: number) => dbMock.current!.from.mock.results[i].value)
    .find((chain: { insert: ReturnType<typeof vi.fn> }) => chain.insert.mock.calls.length > 0);
}

describe("findOrCreateFarmState", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("returns an already-checked existing farm state without touching users or farm_animals", async () => {
    dbMock.current = makeDbMock({
      farm_states: { data: { ...BASE_FARM_ROW, adsgram_demo_checked: true }, error: null },
    });
    const { findOrCreateFarmState } = await import("./state");

    const result = await findOrCreateFarmState("user-1");

    expect(result.coins).toBe(150);
    expect(dbMock.current.from).not.toHaveBeenCalledWith("users");
    expect(dbMock.current.from).not.toHaveBeenCalledWith("farm_animals");
  });

  it("re-checks an existing farm that predates the checked flag, but does not seed an ordinary username", async () => {
    dbMock.current = makeDbMock({
      farm_states: [
        { data: { ...BASE_FARM_ROW, adsgram_demo_checked: false }, error: null }, // select
        { data: null, error: null }, // update (mark checked)
      ],
      users: { data: { telegram_username: "someone_else" }, error: null },
    });
    const { findOrCreateFarmState } = await import("./state");

    const result = await findOrCreateFarmState("user-1b");

    expect(result.coins).toBe(150);
    expect(dbMock.current.from).not.toHaveBeenCalledWith("farm_animals");
  });

  it("seeds an existing, not-yet-checked adsgramsupport farm on its next load", async () => {
    dbMock.current = makeDbMock({
      farm_states: [
        { data: { ...BASE_FARM_ROW, adsgram_demo_checked: false }, error: null },
        { data: null, error: null },
      ],
      users: { data: { telegram_username: "adsgramsupport" }, error: null },
      farm_animals: { data: null, error: null },
    });
    const { findOrCreateFarmState } = await import("./state");

    await findOrCreateFarmState("user-1c");

    const insertChain = findInsertChain("farm_animals");
    expect(insertChain).toBeDefined();
    expect(insertChain.insert).toHaveBeenCalledWith([
      expect.objectContaining({ user_id: "user-1c", slot_index: 0, animal_type_id: "chicken" }),
      expect.objectContaining({ user_id: "user-1c", slot_index: 1, animal_type_id: "chicken" }),
      expect.objectContaining({ user_id: "user-1c", slot_index: 2, animal_type_id: "pig" }),
    ]);
  });

  it("only fills target slots that are still empty for an existing adsgramsupport farm", async () => {
    dbMock.current = makeDbMock({
      farm_states: [
        { data: { ...BASE_FARM_ROW, adsgram_demo_checked: false }, error: null },
        { data: null, error: null },
      ],
      users: { data: { telegram_username: "adsgramsupport" }, error: null },
      farm_animals: { data: [{ slot_index: 0 }], error: null },
    });
    const { findOrCreateFarmState } = await import("./state");

    await findOrCreateFarmState("user-1d");

    const insertChain = findInsertChain("farm_animals");
    expect(insertChain).toBeDefined();
    expect(insertChain.insert).toHaveBeenCalledWith([
      expect.objectContaining({ user_id: "user-1d", slot_index: 1, animal_type_id: "chicken" }),
      expect.objectContaining({ user_id: "user-1d", slot_index: 2, animal_type_id: "pig" }),
    ]);
  });

  it("creates a new farm state and does not seed demo animals for an ordinary username", async () => {
    dbMock.current = makeDbMock({
      farm_states: [
        { data: null, error: null }, // select (no existing row)
        { data: BASE_FARM_ROW, error: null }, // insert
      ],
      users: { data: { telegram_username: "someone_else" }, error: null },
    });
    const { findOrCreateFarmState } = await import("./state");

    const result = await findOrCreateFarmState("user-2");

    expect(result.coins).toBe(150);
    expect(dbMock.current.from).not.toHaveBeenCalledWith("farm_animals");
  });

  it("seeds 2 fed chickens and 1 fed pig for a brand-new adsgramsupport reviewer account", async () => {
    dbMock.current = makeDbMock({
      farm_states: [
        { data: null, error: null },
        { data: BASE_FARM_ROW, error: null },
      ],
      users: { data: { telegram_username: "AdsGramSupport" }, error: null },
      farm_animals: { data: null, error: null },
    });
    const { findOrCreateFarmState } = await import("./state");

    await findOrCreateFarmState("user-3");

    const insertChain = findInsertChain("farm_animals");
    expect(insertChain).toBeDefined();
    expect(insertChain.insert).toHaveBeenCalledWith([
      expect.objectContaining({ user_id: "user-3", slot_index: 0, animal_type_id: "chicken" }),
      expect.objectContaining({ user_id: "user-3", slot_index: 1, animal_type_id: "chicken" }),
      expect.objectContaining({ user_id: "user-3", slot_index: 2, animal_type_id: "pig" }),
    ]);
  });

  it("throws when the users lookup errors while deciding whether to seed", async () => {
    dbMock.current = makeDbMock({
      farm_states: [
        { data: null, error: null },
        { data: BASE_FARM_ROW, error: null },
      ],
      users: { data: null, error: { message: "boom" } },
    });
    const { findOrCreateFarmState } = await import("./state");

    await expect(findOrCreateFarmState("user-4")).rejects.toEqual({ message: "boom" });
  });
});

describe("getMilestones", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  function mockMilestonesDb() {
    return makeDbMock({
      milestones: {
        data: [
          { id: "exporter_1", track: "exporter", tier: 1, name: "Exporter I", emoji: "🛻", target_type: "vehicle_tier", target_value: 1, reward_coins: 300 },
          { id: "logistics_1", track: "logistics", tier: 1, name: "Logistics I", emoji: "📦", target_type: "lifetime_export_deliveries", target_value: 10, reward_coins: 150 },
          { id: "trader_1", track: "trader", tier: 1, name: "Trader I", emoji: "🌍", target_type: "lifetime_export_quantity", target_value: 1000, reward_coins: 400 },
          { id: "orchardist_1", track: "orchardist", tier: 1, name: "Orchardist I", emoji: "🌳", target_type: "lifetime_fruit_collected", target_value: 25, reward_coins: 150 },
          { id: "preserver_1", track: "preserver", tier: 1, name: "Preserver I", emoji: "🥧", target_type: "lifetime_fruit_crafted_collected", target_value: 5, reward_coins: 100 },
          { id: "haggler_1", track: "haggler", tier: 1, name: "Haggler I", emoji: "🤝", target_type: "lifetime_market_trades_completed", target_value: 10, reward_coins: 150 },
        ],
        error: null,
      },
      farm_milestones_claimed: { data: [], error: null },
    });
  }

  it("maps vehicle_tier from the owned vehicle id", async () => {
    dbMock.current = mockMilestonesDb();
    const { getMilestones } = await import("./state");

    const milestones = await getMilestones("user-1", BASE_FARM_STATE, 0, 8, "mini_truck");

    expect(milestones.find((m) => m.id === "exporter_1")?.currentValue).toBe(2);
  });

  it("treats no owned vehicle as tier 0", async () => {
    dbMock.current = mockMilestonesDb();
    const { getMilestones } = await import("./state");

    const milestones = await getMilestones("user-1", BASE_FARM_STATE, 0, 8, null);

    expect(milestones.find((m) => m.id === "exporter_1")?.currentValue).toBe(0);
  });

  it("maps the lifetime export counters from the farm state", async () => {
    dbMock.current = mockMilestonesDb();
    const { getMilestones } = await import("./state");

    const milestones = await getMilestones("user-1", BASE_FARM_STATE, 0, 8, null);

    expect(milestones.find((m) => m.id === "logistics_1")?.currentValue).toBe(7);
    expect(milestones.find((m) => m.id === "trader_1")?.currentValue).toBe(3500);
  });

  it("maps the lifetime orchard/market counters from the farm state", async () => {
    dbMock.current = mockMilestonesDb();
    const { getMilestones } = await import("./state");

    const milestones = await getMilestones("user-1", BASE_FARM_STATE, 0, 8, null);

    expect(milestones.find((m) => m.id === "orchardist_1")?.currentValue).toBe(12);
    expect(milestones.find((m) => m.id === "preserver_1")?.currentValue).toBe(4);
    expect(milestones.find((m) => m.id === "haggler_1")?.currentValue).toBe(9);
  });
});
