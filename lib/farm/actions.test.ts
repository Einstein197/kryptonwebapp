import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeDbMock } from "../../tests/supabase-mock";

const dbMock = vi.hoisted(() => ({ current: null as ReturnType<typeof makeDbMock> | null }));

vi.mock("../supabase/service", () => ({
  createServiceClient: () => dbMock.current,
}));

beforeEach(() => {
  vi.resetModules();
});

describe("plantTile", () => {
  it("forwards args and returns the first row", async () => {
    dbMock.current = makeDbMock({}, { plant_tile: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { plantTile } = await import("./actions");

    const result = await plantTile("user-1", 5, "wheat");

    expect(result).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("plant_tile", {
      p_user_id: "user-1",
      p_tile_index: 5,
      p_crop_id: "wheat",
    });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { plant_tile: { data: null, error: { message: "boom" } } });
    const { plantTile } = await import("./actions");

    await expect(plantTile("user-1", 5, "wheat")).rejects.toEqual({ message: "boom" });
  });

  it("falls back to unknown_error when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { plant_tile: { data: [], error: null } });
    const { plantTile } = await import("./actions");

    expect(await plantTile("user-1", 5, "wheat")).toEqual({ ok: false, reason: "unknown_error" });
  });
});

describe("clearTile", () => {
  it("forwards args and returns the first row", async () => {
    dbMock.current = makeDbMock({}, { clear_tile: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { clearTile } = await import("./actions");

    expect(await clearTile("user-1", 5)).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("clear_tile", { p_user_id: "user-1", p_tile_index: 5 });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { clear_tile: { data: null, error: { message: "boom" } } });
    const { clearTile } = await import("./actions");

    await expect(clearTile("user-1", 5)).rejects.toEqual({ message: "boom" });
  });
});

describe("waterTile", () => {
  it("forwards args and returns the first row", async () => {
    dbMock.current = makeDbMock({}, { water_tile: { data: [{ ok: false, reason: "out_of_water" }], error: null } });
    const { waterTile } = await import("./actions");

    expect(await waterTile("user-1", 2)).toEqual({ ok: false, reason: "out_of_water" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("water_tile", { p_user_id: "user-1", p_tile_index: 2 });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { water_tile: { data: null, error: { message: "boom" } } });
    const { waterTile } = await import("./actions");

    await expect(waterTile("user-1", 2)).rejects.toEqual({ message: "boom" });
  });
});

describe("cancelTile", () => {
  it("maps refund_coins to refundCoins", async () => {
    dbMock.current = makeDbMock(
      {},
      { cancel_tile: { data: [{ ok: true, reason: "ok", refund_coins: 9 }], error: null } }
    );
    const { cancelTile } = await import("./actions");

    expect(await cancelTile("user-1", 3)).toEqual({ ok: true, reason: "ok", refundCoins: 9 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("cancel_tile", { p_user_id: "user-1", p_tile_index: 3 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { cancel_tile: { data: [], error: null } });
    const { cancelTile } = await import("./actions");

    expect(await cancelTile("user-1", 3)).toEqual({ ok: false, reason: "unknown_error", refundCoins: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { cancel_tile: { data: null, error: { message: "boom" } } });
    const { cancelTile } = await import("./actions");

    await expect(cancelTile("user-1", 3)).rejects.toEqual({ message: "boom" });
  });
});

describe("buyWater", () => {
  it("maps water_amount to waterAmount", async () => {
    dbMock.current = makeDbMock({}, { buy_water: { data: [{ ok: true, reason: "ok", water_amount: 40 }], error: null } });
    const { buyWater } = await import("./actions");

    expect(await buyWater("user-1", 20)).toEqual({ ok: true, reason: "ok", waterAmount: 40 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("buy_water", { p_user_id: "user-1", p_quantity: 20 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { buy_water: { data: [], error: null } });
    const { buyWater } = await import("./actions");

    expect(await buyWater("user-1", 20)).toEqual({ ok: false, reason: "unknown_error", waterAmount: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { buy_water: { data: null, error: { message: "boom" } } });
    const { buyWater } = await import("./actions");

    await expect(buyWater("user-1", 20)).rejects.toEqual({ message: "boom" });
  });
});

describe("harvestTile", () => {
  it("returns the full harvest result shape", async () => {
    dbMock.current = makeDbMock(
      {},
      { harvest_tile: { data: [{ ok: true, reason: "ok", quality: "golden", coins: 100, xp: 50, level: 2 }], error: null } }
    );
    const { harvestTile } = await import("./actions");

    expect(await harvestTile("user-1", 3)).toEqual({
      ok: true,
      reason: "ok",
      quality: "golden",
      coins: 100,
      xp: 50,
      level: 2,
    });
  });

  it("falls back to a null-filled result when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { harvest_tile: { data: [], error: null } });
    const { harvestTile } = await import("./actions");

    expect(await harvestTile("user-1", 3)).toEqual({
      ok: false,
      reason: "unknown_error",
      quality: null,
      coins: null,
      xp: null,
      level: null,
    });
  });
});

describe("harvestAllTiles", () => {
  it("returns the full bulk-harvest result shape", async () => {
    dbMock.current = makeDbMock(
      {},
      { harvest_all_tiles: { data: [{ ok: true, reason: "ok", harvested_count: 4, xp: 80, level: 3 }], error: null } }
    );
    const { harvestAllTiles } = await import("./actions");

    expect(await harvestAllTiles("user-1")).toEqual({ ok: true, reason: "ok", harvestedCount: 4, xp: 80, level: 3 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("harvest_all_tiles", { p_user_id: "user-1" });
  });

  it("falls back to a null-filled result when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { harvest_all_tiles: { data: [], error: null } });
    const { harvestAllTiles } = await import("./actions");

    expect(await harvestAllTiles("user-1")).toEqual({
      ok: false,
      reason: "unknown_error",
      harvestedCount: null,
      xp: null,
      level: null,
    });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { harvest_all_tiles: { data: null, error: { message: "boom" } } });
    const { harvestAllTiles } = await import("./actions");

    await expect(harvestAllTiles("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("plantAllTiles", () => {
  it("forwards args and maps planted/watered counts", async () => {
    dbMock.current = makeDbMock(
      {},
      { plant_all_tiles: { data: [{ ok: true, reason: "ok", planted_count: 5, watered_count: 2 }], error: null } }
    );
    const { plantAllTiles } = await import("./actions");

    expect(await plantAllTiles("user-1", "wheat")).toEqual({
      ok: true,
      reason: "ok",
      plantedCount: 5,
      wateredCount: 2,
    });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("plant_all_tiles", {
      p_user_id: "user-1",
      p_crop_id: "wheat",
      p_max_quantity: null,
    });
  });

  it("forwards an explicit max quantity", async () => {
    dbMock.current = makeDbMock(
      {},
      { plant_all_tiles: { data: [{ ok: true, reason: "ok", planted_count: 40, watered_count: 40 }], error: null } }
    );
    const { plantAllTiles } = await import("./actions");

    expect(await plantAllTiles("user-1", "wheat", 40)).toEqual({
      ok: true,
      reason: "ok",
      plantedCount: 40,
      wateredCount: 40,
    });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("plant_all_tiles", {
      p_user_id: "user-1",
      p_crop_id: "wheat",
      p_max_quantity: 40,
    });
  });

  it("falls back to a null-filled result when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { plant_all_tiles: { data: [], error: null } });
    const { plantAllTiles } = await import("./actions");

    expect(await plantAllTiles("user-1", "wheat")).toEqual({
      ok: false,
      reason: "unknown_error",
      plantedCount: null,
      wateredCount: null,
    });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { plant_all_tiles: { data: null, error: { message: "boom" } } });
    const { plantAllTiles } = await import("./actions");

    await expect(plantAllTiles("user-1", "wheat")).rejects.toEqual({ message: "boom" });
  });
});

describe("waterAllTiles", () => {
  it("returns the full bulk-water result shape", async () => {
    dbMock.current = makeDbMock({}, { water_all_tiles: { data: [{ ok: true, reason: "ok", watered_count: 3 }], error: null } });
    const { waterAllTiles } = await import("./actions");

    expect(await waterAllTiles("user-1")).toEqual({ ok: true, reason: "ok", wateredCount: 3 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("water_all_tiles", { p_user_id: "user-1" });
  });

  it("falls back to a null-filled result when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { water_all_tiles: { data: [], error: null } });
    const { waterAllTiles } = await import("./actions");

    expect(await waterAllTiles("user-1")).toEqual({ ok: false, reason: "unknown_error", wateredCount: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { water_all_tiles: { data: null, error: { message: "boom" } } });
    const { waterAllTiles } = await import("./actions");

    await expect(waterAllTiles("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("sellCrops", () => {
  it("forwards args and returns coins", async () => {
    dbMock.current = makeDbMock({}, { sell_crops: { data: [{ ok: true, reason: "ok", coins: 42 }], error: null } });
    const { sellCrops } = await import("./actions");

    expect(await sellCrops("user-1", "wheat", "golden", 3)).toEqual({ ok: true, reason: "ok", coins: 42 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("sell_crops", {
      p_user_id: "user-1",
      p_crop_id: "wheat",
      p_quality: "golden",
      p_quantity: 3,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { sell_crops: { data: [], error: null } });
    const { sellCrops } = await import("./actions");

    expect(await sellCrops("user-1", "wheat", "golden", 3)).toEqual({ ok: false, reason: "unknown_error", coins: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { sell_crops: { data: null, error: { message: "boom" } } });
    const { sellCrops } = await import("./actions");

    await expect(sellCrops("user-1", "wheat", "golden", 3)).rejects.toEqual({ message: "boom" });
  });
});

describe("expandGrid", () => {
  it("maps grid_size to gridSize", async () => {
    dbMock.current = makeDbMock({}, { expand_grid: { data: [{ ok: true, reason: "ok", grid_size: 4 }], error: null } });
    const { expandGrid } = await import("./actions");

    expect(await expandGrid("user-1")).toEqual({ ok: true, reason: "ok", gridSize: 4 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { expand_grid: { data: [], error: null } });
    const { expandGrid } = await import("./actions");

    expect(await expandGrid("user-1")).toEqual({ ok: false, reason: "unknown_error", gridSize: null });
  });
});

describe("collectWellWater", () => {
  it("maps water_amount to waterAmount", async () => {
    dbMock.current = makeDbMock(
      {},
      { collect_well_water: { data: [{ ok: true, reason: "ok", water_amount: 18 }], error: null } }
    );
    const { collectWellWater } = await import("./actions");

    expect(await collectWellWater("user-1")).toEqual({ ok: true, reason: "ok", waterAmount: 18 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { collect_well_water: { data: [], error: null } });
    const { collectWellWater } = await import("./actions");

    expect(await collectWellWater("user-1")).toEqual({ ok: false, reason: "unknown_error", waterAmount: null });
  });
});

describe("upgradeWell", () => {
  it("maps well_level to wellLevel", async () => {
    dbMock.current = makeDbMock({}, { upgrade_well: { data: [{ ok: true, reason: "ok", well_level: 2 }], error: null } });
    const { upgradeWell } = await import("./actions");

    expect(await upgradeWell("user-1")).toEqual({ ok: true, reason: "ok", wellLevel: 2 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { upgrade_well: { data: [], error: null } });
    const { upgradeWell } = await import("./actions");

    expect(await upgradeWell("user-1")).toEqual({ ok: false, reason: "unknown_error", wellLevel: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { upgrade_well: { data: null, error: { message: "boom" } } });
    const { upgradeWell } = await import("./actions");

    await expect(upgradeWell("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("upgradeWellStorage", () => {
  it("maps well_storage_level and water_capacity", async () => {
    dbMock.current = makeDbMock(
      {},
      { upgrade_well_storage: { data: [{ ok: true, reason: "ok", well_storage_level: 2, water_capacity: 40 }], error: null } }
    );
    const { upgradeWellStorage } = await import("./actions");

    expect(await upgradeWellStorage("user-1")).toEqual({ ok: true, reason: "ok", wellStorageLevel: 2, waterCapacity: 40 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { upgrade_well_storage: { data: [], error: null } });
    const { upgradeWellStorage } = await import("./actions");

    expect(await upgradeWellStorage("user-1")).toEqual({
      ok: false,
      reason: "unknown_error",
      wellStorageLevel: null,
      waterCapacity: null,
    });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { upgrade_well_storage: { data: null, error: { message: "boom" } } });
    const { upgradeWellStorage } = await import("./actions");

    await expect(upgradeWellStorage("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("buyAnimal", () => {
  it("forwards args", async () => {
    dbMock.current = makeDbMock({}, { buy_animal: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { buyAnimal } = await import("./actions");

    expect(await buyAnimal("user-1", 0, "chicken")).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("buy_animal", {
      p_user_id: "user-1",
      p_slot_index: 0,
      p_animal_type_id: "chicken",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { buy_animal: { data: [], error: null } });
    const { buyAnimal } = await import("./actions");

    expect(await buyAnimal("user-1", 0, "chicken")).toEqual({ ok: false, reason: "unknown_error" });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { buy_animal: { data: null, error: { message: "boom" } } });
    const { buyAnimal } = await import("./actions");

    await expect(buyAnimal("user-1", 0, "chicken")).rejects.toEqual({ message: "boom" });
  });
});

describe("feedAnimal", () => {
  it("forwards args, defaulting usePremium to false", async () => {
    dbMock.current = makeDbMock({}, { feed_animal: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { feedAnimal } = await import("./actions");

    expect(await feedAnimal("user-1", 7)).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("feed_animal", {
      p_user_id: "user-1",
      p_animal_id: 7,
      p_use_premium: false,
    });
  });

  it("forwards usePremium when set", async () => {
    dbMock.current = makeDbMock({}, { feed_animal: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { feedAnimal } = await import("./actions");

    await feedAnimal("user-1", 7, true);
    expect(dbMock.current.rpc).toHaveBeenCalledWith("feed_animal", {
      p_user_id: "user-1",
      p_animal_id: 7,
      p_use_premium: true,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { feed_animal: { data: [], error: null } });
    const { feedAnimal } = await import("./actions");

    expect(await feedAnimal("user-1", 7)).toEqual({ ok: false, reason: "unknown_error" });
  });
});

describe("collectAnimal", () => {
  it("returns coins and xp/level, defaulting keep to false", async () => {
    dbMock.current = makeDbMock(
      {},
      { collect_animal: { data: [{ ok: true, reason: "ok", coins: 75, xp: 6, level: 1 }], error: null } }
    );
    const { collectAnimal } = await import("./actions");

    expect(await collectAnimal("user-1", 7)).toEqual({ ok: true, reason: "ok", coins: 75, xp: 6, level: 1 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("collect_animal", {
      p_user_id: "user-1",
      p_animal_id: 7,
      p_keep: false,
    });
  });

  it("forwards keep when set", async () => {
    dbMock.current = makeDbMock(
      {},
      { collect_animal: { data: [{ ok: true, reason: "kept", coins: 10, xp: 6, level: 1 }], error: null } }
    );
    const { collectAnimal } = await import("./actions");

    await collectAnimal("user-1", 7, true);
    expect(dbMock.current.rpc).toHaveBeenCalledWith("collect_animal", {
      p_user_id: "user-1",
      p_animal_id: 7,
      p_keep: true,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { collect_animal: { data: [], error: null } });
    const { collectAnimal } = await import("./actions");

    expect(await collectAnimal("user-1", 7)).toEqual({ ok: false, reason: "unknown_error", coins: null, xp: null, level: null });
  });
});

describe("sellAnimal", () => {
  it("forwards args and returns coins", async () => {
    dbMock.current = makeDbMock({}, { sell_animal: { data: [{ ok: true, reason: "ok", coins: 175 }], error: null } });
    const { sellAnimal } = await import("./actions");

    expect(await sellAnimal("user-1", 7)).toEqual({ ok: true, reason: "ok", coins: 175 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("sell_animal", {
      p_user_id: "user-1",
      p_animal_id: 7,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { sell_animal: { data: [], error: null } });
    const { sellAnimal } = await import("./actions");

    expect(await sellAnimal("user-1", 7)).toEqual({ ok: false, reason: "unknown_error", coins: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { sell_animal: { data: null, error: { message: "boom" } } });
    const { sellAnimal } = await import("./actions");

    await expect(sellAnimal("user-1", 7)).rejects.toEqual({ message: "boom" });
  });
});

describe("craftFeed", () => {
  it("forwards args", async () => {
    dbMock.current = makeDbMock({}, { craft_feed: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { craftFeed } = await import("./actions");

    expect(await craftFeed("user-1", "grain", 2)).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("craft_feed", {
      p_user_id: "user-1",
      p_feed_type_id: "grain",
      p_quantity: 2,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { craft_feed: { data: [], error: null } });
    const { craftFeed } = await import("./actions");

    expect(await craftFeed("user-1", "grain", 2)).toEqual({ ok: false, reason: "unknown_error" });
  });
});

describe("startProductCraft", () => {
  it("forwards args and returns the first row", async () => {
    dbMock.current = makeDbMock({}, { start_product_craft: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { startProductCraft } = await import("./actions");

    expect(await startProductCraft("user-1", "chicken")).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("start_product_craft", {
      p_user_id: "user-1",
      p_animal_type_id: "chicken",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { start_product_craft: { data: [], error: null } });
    const { startProductCraft } = await import("./actions");

    expect(await startProductCraft("user-1", "chicken")).toEqual({ ok: false, reason: "unknown_error" });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { start_product_craft: { data: null, error: { message: "boom" } } });
    const { startProductCraft } = await import("./actions");

    await expect(startProductCraft("user-1", "chicken")).rejects.toEqual({ message: "boom" });
  });
});

describe("collectProductCraft", () => {
  it("forwards args and returns xp/level", async () => {
    dbMock.current = makeDbMock(
      {},
      { collect_product_craft: { data: [{ ok: true, reason: "ok", xp: 18, level: 1 }], error: null } }
    );
    const { collectProductCraft } = await import("./actions");

    expect(await collectProductCraft("user-1", "chicken")).toEqual({ ok: true, reason: "ok", xp: 18, level: 1 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("collect_product_craft", {
      p_user_id: "user-1",
      p_animal_type_id: "chicken",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { collect_product_craft: { data: [], error: null } });
    const { collectProductCraft } = await import("./actions");

    expect(await collectProductCraft("user-1", "chicken")).toEqual({ ok: false, reason: "unknown_error", xp: null, level: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { collect_product_craft: { data: null, error: { message: "boom" } } });
    const { collectProductCraft } = await import("./actions");

    await expect(collectProductCraft("user-1", "chicken")).rejects.toEqual({ message: "boom" });
  });
});

describe("sellCraftedProduct", () => {
  it("forwards args and returns coins", async () => {
    dbMock.current = makeDbMock(
      {},
      { sell_crafted_product: { data: [{ ok: true, reason: "ok", coins: 90 }], error: null } }
    );
    const { sellCraftedProduct } = await import("./actions");

    expect(await sellCraftedProduct("user-1", "chicken", 1)).toEqual({ ok: true, reason: "ok", coins: 90 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("sell_crafted_product", {
      p_user_id: "user-1",
      p_animal_type_id: "chicken",
      p_quantity: 1,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { sell_crafted_product: { data: [], error: null } });
    const { sellCraftedProduct } = await import("./actions");

    expect(await sellCraftedProduct("user-1", "chicken", 1)).toEqual({ ok: false, reason: "unknown_error", coins: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { sell_crafted_product: { data: null, error: { message: "boom" } } });
    const { sellCraftedProduct } = await import("./actions");

    await expect(sellCraftedProduct("user-1", "chicken", 1)).rejects.toEqual({ message: "boom" });
  });
});

describe("claimDailyChallenge", () => {
  it("forwards args and returns coins/xp/level", async () => {
    dbMock.current = makeDbMock(
      {},
      { claim_daily_challenge: { data: [{ ok: true, reason: "ok", coins: 190, xp: 20, level: 1 }], error: null } }
    );
    const { claimDailyChallenge } = await import("./actions");

    expect(await claimDailyChallenge("user-1", "harvest_10")).toEqual({
      ok: true,
      reason: "ok",
      coins: 190,
      xp: 20,
      level: 1,
    });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("claim_daily_challenge", {
      p_user_id: "user-1",
      p_challenge_id: "harvest_10",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { claim_daily_challenge: { data: [], error: null } });
    const { claimDailyChallenge } = await import("./actions");

    expect(await claimDailyChallenge("user-1", "harvest_10")).toEqual({
      ok: false,
      reason: "unknown_error",
      coins: null,
      xp: null,
      level: null,
    });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { claim_daily_challenge: { data: null, error: { message: "boom" } } });
    const { claimDailyChallenge } = await import("./actions");

    await expect(claimDailyChallenge("user-1", "harvest_10")).rejects.toEqual({ message: "boom" });
  });
});

describe("claimMilestone", () => {
  it("forwards args and returns coins", async () => {
    dbMock.current = makeDbMock({}, { claim_milestone: { data: [{ ok: true, reason: "ok", coins: 200 }], error: null } });
    const { claimMilestone } = await import("./actions");

    expect(await claimMilestone("user-1", "harvester_1")).toEqual({ ok: true, reason: "ok", coins: 200 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("claim_milestone", {
      p_user_id: "user-1",
      p_milestone_id: "harvester_1",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { claim_milestone: { data: [], error: null } });
    const { claimMilestone } = await import("./actions");

    expect(await claimMilestone("user-1", "harvester_1")).toEqual({ ok: false, reason: "unknown_error", coins: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { claim_milestone: { data: null, error: { message: "boom" } } });
    const { claimMilestone } = await import("./actions");

    await expect(claimMilestone("user-1", "harvester_1")).rejects.toEqual({ message: "boom" });
  });
});

describe("claimBattlePassTier", () => {
  it("forwards args and returns coins", async () => {
    dbMock.current = makeDbMock({}, { claim_battle_pass_tier: { data: [{ ok: true, reason: "ok", coins: 160 }], error: null } });
    const { claimBattlePassTier } = await import("./actions");

    expect(await claimBattlePassTier("user-1", 3)).toEqual({ ok: true, reason: "ok", coins: 160 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("claim_battle_pass_tier", { p_user_id: "user-1", p_tier: 3 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { claim_battle_pass_tier: { data: [], error: null } });
    const { claimBattlePassTier } = await import("./actions");

    expect(await claimBattlePassTier("user-1", 3)).toEqual({ ok: false, reason: "unknown_error", coins: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { claim_battle_pass_tier: { data: null, error: { message: "boom" } } });
    const { claimBattlePassTier } = await import("./actions");

    await expect(claimBattlePassTier("user-1", 3)).rejects.toEqual({ message: "boom" });
  });
});

describe("createMarketOffer", () => {
  it("forwards give/want and returns the new offer id", async () => {
    dbMock.current = makeDbMock(
      {},
      { create_market_offer: { data: [{ ok: true, reason: "ok", offer_id: 7 }], error: null } }
    );
    const { createMarketOffer } = await import("./actions");

    const give = { kind: "animal_product", itemId: "chicken", quality: null, quantity: 2 };
    const want = { kind: "crop", itemId: "potato", quality: "normal", quantity: 2 };
    expect(await createMarketOffer("user-1", give, want)).toEqual({ ok: true, reason: "ok", offerId: 7 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("create_market_offer", {
      p_user_id: "user-1",
      p_give_item_kind: "animal_product",
      p_give_item_id: "chicken",
      p_give_quality: null,
      p_give_quantity: 2,
      p_want_item_kind: "crop",
      p_want_item_id: "potato",
      p_want_quality: "normal",
      p_want_quantity: 2,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { create_market_offer: { data: [], error: null } });
    const { createMarketOffer } = await import("./actions");

    const give = { kind: "coins", itemId: null, quality: null, quantity: 10 };
    const want = { kind: "feed", itemId: "grain", quality: null, quantity: 1 };
    expect(await createMarketOffer("user-1", give, want)).toEqual({ ok: false, reason: "unknown_error", offerId: null });
  });
});

describe("cancelMarketOffer", () => {
  it("forwards args", async () => {
    dbMock.current = makeDbMock({}, { cancel_market_offer: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { cancelMarketOffer } = await import("./actions");

    expect(await cancelMarketOffer("user-1", 7)).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("cancel_market_offer", { p_user_id: "user-1", p_offer_id: 7 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { cancel_market_offer: { data: [], error: null } });
    const { cancelMarketOffer } = await import("./actions");

    expect(await cancelMarketOffer("user-1", 7)).toEqual({ ok: false, reason: "unknown_error" });
  });
});

describe("acceptMarketOffer", () => {
  it("forwards args", async () => {
    dbMock.current = makeDbMock({}, { accept_market_offer: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { acceptMarketOffer } = await import("./actions");

    expect(await acceptMarketOffer("user-1", 7)).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("accept_market_offer", { p_user_id: "user-1", p_offer_id: 7 });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { accept_market_offer: { data: [], error: null } });
    const { acceptMarketOffer } = await import("./actions");

    expect(await acceptMarketOffer("user-1", 7)).toEqual({ ok: false, reason: "unknown_error" });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { accept_market_offer: { data: null, error: { message: "boom" } } });
    const { acceptMarketOffer } = await import("./actions");

    await expect(acceptMarketOffer("user-1", 7)).rejects.toEqual({ message: "boom" });
  });
});

describe("buyTheme", () => {
  it("forwards args", async () => {
    dbMock.current = makeDbMock({}, { buy_theme: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { buyTheme } = await import("./actions");

    expect(await buyTheme("user-1", "autumn_harvest")).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("buy_theme", { p_user_id: "user-1", p_theme_id: "autumn_harvest" });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { buy_theme: { data: [], error: null } });
    const { buyTheme } = await import("./actions");

    expect(await buyTheme("user-1", "autumn_harvest")).toEqual({ ok: false, reason: "unknown_error" });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { buy_theme: { data: null, error: { message: "boom" } } });
    const { buyTheme } = await import("./actions");

    await expect(buyTheme("user-1", "autumn_harvest")).rejects.toEqual({ message: "boom" });
  });
});

describe("setFarmTheme", () => {
  it("forwards args", async () => {
    dbMock.current = makeDbMock({}, { set_farm_theme: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { setFarmTheme } = await import("./actions");

    expect(await setFarmTheme("user-1", "midnight_harvest")).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("set_farm_theme", {
      p_user_id: "user-1",
      p_theme_id: "midnight_harvest",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { set_farm_theme: { data: [], error: null } });
    const { setFarmTheme } = await import("./actions");

    expect(await setFarmTheme("user-1", "midnight_harvest")).toEqual({ ok: false, reason: "unknown_error" });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { set_farm_theme: { data: null, error: { message: "boom" } } });
    const { setFarmTheme } = await import("./actions");

    await expect(setFarmTheme("user-1", "midnight_harvest")).rejects.toEqual({ message: "boom" });
  });
});

describe("buyTree", () => {
  it("forwards args", async () => {
    dbMock.current = makeDbMock({}, { buy_tree: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { buyTree } = await import("./actions");

    expect(await buyTree("user-1", 2, "apple")).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("buy_tree", {
      p_user_id: "user-1",
      p_slot_index: 2,
      p_tree_type_id: "apple",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { buy_tree: { data: [], error: null } });
    const { buyTree } = await import("./actions");

    expect(await buyTree("user-1", 2, "apple")).toEqual({ ok: false, reason: "unknown_error" });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { buy_tree: { data: null, error: { message: "boom" } } });
    const { buyTree } = await import("./actions");

    await expect(buyTree("user-1", 2, "apple")).rejects.toEqual({ message: "boom" });
  });
});

describe("collectTree", () => {
  it("returns the full collect result shape", async () => {
    dbMock.current = makeDbMock(
      {},
      { collect_tree: { data: [{ ok: true, reason: "ok", xp: 8, level: 11 }], error: null } }
    );
    const { collectTree } = await import("./actions");

    expect(await collectTree("user-1", 5)).toEqual({ ok: true, reason: "ok", xp: 8, level: 11 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("collect_tree", { p_user_id: "user-1", p_tree_id: 5 });
  });

  it("falls back to a null-filled result when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { collect_tree: { data: [], error: null } });
    const { collectTree } = await import("./actions");

    expect(await collectTree("user-1", 5)).toEqual({ ok: false, reason: "unknown_error", xp: null, level: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { collect_tree: { data: null, error: { message: "boom" } } });
    const { collectTree } = await import("./actions");

    await expect(collectTree("user-1", 5)).rejects.toEqual({ message: "boom" });
  });
});

describe("chopTree", () => {
  it("forwards args and returns the removal readiness time", async () => {
    dbMock.current = makeDbMock(
      {},
      { chop_tree: { data: [{ ok: true, reason: "ok", removal_ready_at: "2026-11-17T16:00:00.000Z" }], error: null } }
    );
    const { chopTree } = await import("./actions");

    expect(await chopTree("user-1", 5)).toEqual({
      ok: true,
      reason: "ok",
      removalReadyAt: "2026-11-17T16:00:00.000Z",
    });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("chop_tree", { p_user_id: "user-1", p_tree_id: 5 });
  });

  it("falls back to a null-filled result when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { chop_tree: { data: [], error: null } });
    const { chopTree } = await import("./actions");

    expect(await chopTree("user-1", 5)).toEqual({ ok: false, reason: "unknown_error", removalReadyAt: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { chop_tree: { data: null, error: { message: "boom" } } });
    const { chopTree } = await import("./actions");

    await expect(chopTree("user-1", 5)).rejects.toEqual({ message: "boom" });
  });
});

describe("sellFruit", () => {
  it("forwards args and returns coins", async () => {
    dbMock.current = makeDbMock({}, { sell_fruit: { data: [{ ok: true, reason: "ok", coins: 60 }], error: null } });
    const { sellFruit } = await import("./actions");

    expect(await sellFruit("user-1", "apple", 4)).toEqual({ ok: true, reason: "ok", coins: 60 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("sell_fruit", {
      p_user_id: "user-1",
      p_tree_type_id: "apple",
      p_quantity: 4,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { sell_fruit: { data: [], error: null } });
    const { sellFruit } = await import("./actions");

    expect(await sellFruit("user-1", "apple", 4)).toEqual({ ok: false, reason: "unknown_error", coins: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { sell_fruit: { data: null, error: { message: "boom" } } });
    const { sellFruit } = await import("./actions");

    await expect(sellFruit("user-1", "apple", 4)).rejects.toEqual({ message: "boom" });
  });
});

describe("startFruitCraft", () => {
  it("forwards args and returns the first row", async () => {
    dbMock.current = makeDbMock({}, { start_fruit_craft: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { startFruitCraft } = await import("./actions");

    expect(await startFruitCraft("user-1", "apple")).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("start_fruit_craft", {
      p_user_id: "user-1",
      p_tree_type_id: "apple",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { start_fruit_craft: { data: [], error: null } });
    const { startFruitCraft } = await import("./actions");

    expect(await startFruitCraft("user-1", "apple")).toEqual({ ok: false, reason: "unknown_error" });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { start_fruit_craft: { data: null, error: { message: "boom" } } });
    const { startFruitCraft } = await import("./actions");

    await expect(startFruitCraft("user-1", "apple")).rejects.toEqual({ message: "boom" });
  });
});

describe("collectFruitCraft", () => {
  it("forwards args and returns xp/level", async () => {
    dbMock.current = makeDbMock(
      {},
      { collect_fruit_craft: { data: [{ ok: true, reason: "ok", xp: 24, level: 11 }], error: null } }
    );
    const { collectFruitCraft } = await import("./actions");

    expect(await collectFruitCraft("user-1", "apple")).toEqual({ ok: true, reason: "ok", xp: 24, level: 11 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("collect_fruit_craft", {
      p_user_id: "user-1",
      p_tree_type_id: "apple",
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { collect_fruit_craft: { data: [], error: null } });
    const { collectFruitCraft } = await import("./actions");

    expect(await collectFruitCraft("user-1", "apple")).toEqual({ ok: false, reason: "unknown_error", xp: null, level: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { collect_fruit_craft: { data: null, error: { message: "boom" } } });
    const { collectFruitCraft } = await import("./actions");

    await expect(collectFruitCraft("user-1", "apple")).rejects.toEqual({ message: "boom" });
  });
});

describe("sellCraftedFruitProduct", () => {
  it("forwards args and returns coins", async () => {
    dbMock.current = makeDbMock(
      {},
      { sell_crafted_fruit_product: { data: [{ ok: true, reason: "ok", coins: 90 }], error: null } }
    );
    const { sellCraftedFruitProduct } = await import("./actions");

    expect(await sellCraftedFruitProduct("user-1", "apple", 1)).toEqual({ ok: true, reason: "ok", coins: 90 });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("sell_crafted_fruit_product", {
      p_user_id: "user-1",
      p_tree_type_id: "apple",
      p_quantity: 1,
    });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { sell_crafted_fruit_product: { data: [], error: null } });
    const { sellCraftedFruitProduct } = await import("./actions");

    expect(await sellCraftedFruitProduct("user-1", "apple", 1)).toEqual({ ok: false, reason: "unknown_error", coins: null });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { sell_crafted_fruit_product: { data: null, error: { message: "boom" } } });
    const { sellCraftedFruitProduct } = await import("./actions");

    await expect(sellCraftedFruitProduct("user-1", "apple", 1)).rejects.toEqual({ message: "boom" });
  });
});

describe("buyVehicle", () => {
  it("forwards args", async () => {
    dbMock.current = makeDbMock({}, { buy_vehicle: { data: [{ ok: true, reason: "ok" }], error: null } });
    const { buyVehicle } = await import("./actions");

    expect(await buyVehicle("user-1", "saveiro")).toEqual({ ok: true, reason: "ok" });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("buy_vehicle", { p_user_id: "user-1", p_vehicle_id: "saveiro" });
  });

  it("falls back cleanly when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { buy_vehicle: { data: [], error: null } });
    const { buyVehicle } = await import("./actions");

    expect(await buyVehicle("user-1", "saveiro")).toEqual({ ok: false, reason: "unknown_error" });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { buy_vehicle: { data: null, error: { message: "boom" } } });
    const { buyVehicle } = await import("./actions");

    await expect(buyVehicle("user-1", "saveiro")).rejects.toEqual({ message: "boom" });
  });
});

describe("contributeToExportOrder", () => {
  it("forwards args and returns the full reward shape", async () => {
    dbMock.current = makeDbMock(
      {},
      {
        contribute_to_export_order: {
          data: [{ ok: true, reason: "ok", rewarded_coins: 120, rewarded_xp: 30, level: 12 }],
          error: null,
        },
      }
    );
    const { contributeToExportOrder } = await import("./actions");

    expect(await contributeToExportOrder("user-1", "golden", 50)).toEqual({
      ok: true,
      reason: "ok",
      rewardedCoins: 120,
      rewardedXp: 30,
      level: 12,
    });
    expect(dbMock.current.rpc).toHaveBeenCalledWith("contribute_to_export_order", {
      p_user_id: "user-1",
      p_quality: "golden",
      p_quantity: 50,
    });
  });

  it("falls back to a null-filled result when no row comes back", async () => {
    dbMock.current = makeDbMock({}, { contribute_to_export_order: { data: [], error: null } });
    const { contributeToExportOrder } = await import("./actions");

    expect(await contributeToExportOrder("user-1", "normal", 10)).toEqual({
      ok: false,
      reason: "unknown_error",
      rewardedCoins: null,
      rewardedXp: null,
      level: null,
    });
  });

  it("throws on RPC error", async () => {
    dbMock.current = makeDbMock({}, { contribute_to_export_order: { data: null, error: { message: "boom" } } });
    const { contributeToExportOrder } = await import("./actions");

    await expect(contributeToExportOrder("user-1", "normal", 10)).rejects.toEqual({ message: "boom" });
  });
});
