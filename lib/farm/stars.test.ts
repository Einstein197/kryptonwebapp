import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeDbMock } from "../../tests/supabase-mock";

const dbMock = vi.hoisted(() => ({ current: null as ReturnType<typeof makeDbMock> | null }));

vi.mock("../supabase/service", () => ({
  createServiceClient: () => dbMock.current,
}));

describe("createPendingPurchase", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("inserts a pending row and returns its id", async () => {
    dbMock.current = makeDbMock({ stars_purchases: { data: { id: 7 }, error: null } });
    const { createPendingPurchase } = await import("./stars");

    const id = await createPendingPurchase("user-1", "ad_boost", "instant_finish", 8, { target: "tile", tileIndex: 3 });

    expect(id).toBe(7);
    expect(dbMock.current.from).toHaveBeenCalledWith("stars_purchases");
  });

  it("throws on insert error", async () => {
    dbMock.current = makeDbMock({ stars_purchases: { data: null, error: { message: "boom" } } });
    const { createPendingPurchase } = await import("./stars");

    await expect(createPendingPurchase("user-1", "buy_coins", "buy_coins", 10, { coins: 100 })).rejects.toEqual({
      message: "boom",
    });
  });
});

describe("getStarsPurchases", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("maps rows to camelCase", async () => {
    dbMock.current = makeDbMock({
      stars_purchases: {
        data: [
          {
            id: 1,
            product: "ad_boost",
            action: "instant_finish",
            stars_amount: 8,
            status: "completed",
            error: null,
            created_at: "2026-11-16T00:00:00Z",
            completed_at: "2026-11-16T00:00:05Z",
          },
        ],
        error: null,
      },
    });
    const { getStarsPurchases } = await import("./stars");

    expect(await getStarsPurchases("user-1")).toEqual([
      {
        id: 1,
        product: "ad_boost",
        action: "instant_finish",
        starsAmount: 8,
        status: "completed",
        error: null,
        createdAt: "2026-11-16T00:00:00Z",
        completedAt: "2026-11-16T00:00:05Z",
      },
    ]);
  });

  it("throws on select error", async () => {
    dbMock.current = makeDbMock({ stars_purchases: { data: null, error: { message: "boom" } } });
    const { getStarsPurchases } = await import("./stars");

    await expect(getStarsPurchases("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("handleSuccessfulPayment", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("does nothing for a non-numeric payload instead of throwing", async () => {
    dbMock.current = makeDbMock({});
    const { handleSuccessfulPayment } = await import("./stars");

    await expect(handleSuccessfulPayment({ payload: "not a number", telegramChargeId: "charge-1" })).resolves.toBeUndefined();
    expect(dbMock.current.from).not.toHaveBeenCalled();
  });

  it("does nothing if the claim update matches no row (not found, or already processed by an earlier/retried delivery)", async () => {
    dbMock.current = makeDbMock({ stars_purchases: { data: null, error: null } });
    const { handleSuccessfulPayment } = await import("./stars");

    await expect(handleSuccessfulPayment({ payload: "999", telegramChargeId: "charge-1" })).resolves.toBeUndefined();
  });

  it("activates the battle pass for a product=battle_pass purchase, then marks it completed", async () => {
    dbMock.current = makeDbMock({
      stars_purchases: [
        { data: { user_id: "user-1", product: "battle_pass", action: null, payload: {} }, error: null }, // select
        { data: null, error: null }, // update (mark completed)
      ],
      battle_pass_subscriptions: { data: null, error: null },
    });
    const { handleSuccessfulPayment } = await import("./stars");

    await handleSuccessfulPayment({ payload: "42", telegramChargeId: "charge-1" });

    expect(dbMock.current.from).toHaveBeenCalledWith("battle_pass_subscriptions");
  });

  it("redeems a non-battle-pass purchase via redeem_stars_purchase, then marks it completed", async () => {
    dbMock.current = makeDbMock(
      {
        stars_purchases: [
          {
            data: { user_id: "user-1", product: "ad_boost", action: "instant_finish", payload: { target: "tile", tileIndex: 3 } },
            error: null,
          },
          { data: null, error: null },
        ],
      },
      { redeem_stars_purchase: { data: [{ ok: true, reason: "ok" }], error: null } }
    );
    const { handleSuccessfulPayment } = await import("./stars");

    await handleSuccessfulPayment({ payload: "42", telegramChargeId: "charge-2" });

    expect(dbMock.current.rpc).toHaveBeenCalledWith("redeem_stars_purchase", {
      p_user_id: "user-1",
      p_action: "instant_finish",
      p_payload: { target: "tile", tileIndex: 3 },
    });
  });

  it("marks the purchase failed and rethrows if redeem_stars_purchase errors", async () => {
    dbMock.current = makeDbMock(
      {
        stars_purchases: [
          { data: { user_id: "user-1", product: "buy_coins", action: "buy_coins", payload: { coins: 100 } }, error: null },
          { data: null, error: null },
        ],
      },
      { redeem_stars_purchase: { data: null, error: { message: "boom" } } }
    );
    const { handleSuccessfulPayment } = await import("./stars");

    await expect(handleSuccessfulPayment({ payload: "42", telegramChargeId: "charge-2" })).rejects.toEqual({
      message: "boom",
    });
  });
});
