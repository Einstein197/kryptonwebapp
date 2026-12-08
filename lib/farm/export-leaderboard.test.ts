import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeDbMock } from "../../tests/supabase-mock";

const dbMock = vi.hoisted(() => ({ current: null as ReturnType<typeof makeDbMock> | null }));

vi.mock("../supabase/service", () => ({
  createServiceClient: () => dbMock.current,
}));

describe("getTopSuppliersToday", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("ranks by quantity and flags the current user", async () => {
    dbMock.current = makeDbMock(
      {
        users: {
          data: [
            { id: "user-1", first_name: "Alice", telegram_username: "alice" },
            { id: "user-2", first_name: "Bob", telegram_username: null },
          ],
          error: null,
        },
      },
      { get_top_suppliers_today: { data: [{ user_id: "user-1", quantity: 500 }, { user_id: "user-2", quantity: 300 }], error: null } }
    );
    const { getTopSuppliersToday } = await import("./export-leaderboard");

    const entries = await getTopSuppliersToday("user-2");

    expect(entries).toEqual([
      { rank: 1, firstName: "Alice", username: "alice", quantity: 500, isMe: false },
      { rank: 2, firstName: "Bob", username: null, quantity: 300, isMe: true },
    ]);
  });

  it("returns an empty list when nobody has contributed today", async () => {
    dbMock.current = makeDbMock(
      { users: { data: [], error: null } },
      { get_top_suppliers_today: { data: [], error: null } }
    );
    const { getTopSuppliersToday } = await import("./export-leaderboard");

    expect(await getTopSuppliersToday("user-1")).toEqual([]);
  });

  it("throws when the RPC call errors", async () => {
    dbMock.current = makeDbMock({}, { get_top_suppliers_today: { data: null, error: { message: "boom" } } });
    const { getTopSuppliersToday } = await import("./export-leaderboard");

    await expect(getTopSuppliersToday("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("getYesterdaysSupplierWinners", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("maps payout rows to named entries", async () => {
    dbMock.current = makeDbMock({
      export_daily_leaderboard_payouts: {
        data: [{ rank: 1, user_id: "user-1", quantity: 900, coins: 2000, xp: 1000 }],
        error: null,
      },
      users: { data: [{ id: "user-1", first_name: "Alice", telegram_username: "alice" }], error: null },
    });
    const { getYesterdaysSupplierWinners } = await import("./export-leaderboard");

    const entries = await getYesterdaysSupplierWinners("user-1");

    expect(entries).toEqual([
      { rank: 1, firstName: "Alice", username: "alice", quantity: 900, coins: 2000, xp: 1000, isMe: true },
    ]);
  });

  it("throws when the payouts query errors", async () => {
    dbMock.current = makeDbMock({
      export_daily_leaderboard_payouts: { data: null, error: { message: "boom" } },
    });
    const { getYesterdaysSupplierWinners } = await import("./export-leaderboard");

    await expect(getYesterdaysSupplierWinners("user-1")).rejects.toEqual({ message: "boom" });
  });
});

describe("closeExportDailyLeaderboardIfDue", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("calls the lazy-close RPC with no args", async () => {
    dbMock.current = makeDbMock({}, { close_export_daily_leaderboard_if_due: { data: null, error: null } });
    const { closeExportDailyLeaderboardIfDue } = await import("./export-leaderboard");

    await closeExportDailyLeaderboardIfDue();

    expect(dbMock.current.rpc).toHaveBeenCalledWith("close_export_daily_leaderboard_if_due");
  });

  it("throws when the RPC call errors", async () => {
    dbMock.current = makeDbMock({}, { close_export_daily_leaderboard_if_due: { data: null, error: { message: "boom" } } });
    const { closeExportDailyLeaderboardIfDue } = await import("./export-leaderboard");

    await expect(closeExportDailyLeaderboardIfDue()).rejects.toEqual({ message: "boom" });
  });
});
