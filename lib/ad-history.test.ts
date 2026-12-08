import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeDbMock } from "../tests/supabase-mock";

const dbMock = vi.hoisted(() => ({ current: null as ReturnType<typeof makeDbMock> | null }));

vi.mock("./supabase/service", () => ({
  createServiceClient: () => dbMock.current,
}));

describe("getAdHistory", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("maps rows to the public shape, most recent first", async () => {
    dbMock.current = makeDbMock({
      ad_views: {
        data: [
          { id: 2, reward_sats: 1, viewed_at: "2026-11-12T10:00:00.000Z" },
          { id: 1, reward_sats: 1, viewed_at: "2026-11-11T10:00:00.000Z" },
        ],
        error: null,
      },
    });
    const { getAdHistory } = await import("./ad-history");

    const history = await getAdHistory("user-1");

    expect(history).toEqual([
      { id: 2, rewardSats: 1, viewedAt: "2026-11-12T10:00:00.000Z" },
      { id: 1, rewardSats: 1, viewedAt: "2026-11-11T10:00:00.000Z" },
    ]);
  });

  it("throws when the query errors", async () => {
    dbMock.current = makeDbMock({ ad_views: { data: null, error: { message: "boom" } } });
    const { getAdHistory } = await import("./ad-history");

    await expect(getAdHistory("user-1")).rejects.toEqual({ message: "boom" });
  });
});
