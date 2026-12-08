import { describe, it, expect } from "vitest";
import { getTileStatus } from "./tile-status";

const GROW_SECONDS = 60;
const NOW = new Date("2026-11-13T12:00:00.000Z");

function secondsAgo(seconds: number): Date {
  return new Date(NOW.getTime() - seconds * 1000);
}

describe("getTileStatus", () => {
  it("is empty when there is no crop planted", () => {
    expect(getTileStatus({ cropId: null, plantedAt: null, wateredAt: null }, GROW_SECONDS, NOW)).toBe(
      "empty"
    );
  });

  it("is empty when cropId is set but plantedAt is missing (defensive)", () => {
    expect(getTileStatus({ cropId: "wheat", plantedAt: null, wateredAt: null }, GROW_SECONDS, NOW)).toBe(
      "empty"
    );
  });

  it("is growing right after planting, watered or not", () => {
    expect(
      getTileStatus({ cropId: "wheat", plantedAt: secondsAgo(1), wateredAt: null }, GROW_SECONDS, NOW)
    ).toBe("growing");
    expect(
      getTileStatus({ cropId: "wheat", plantedAt: secondsAgo(1), wateredAt: secondsAgo(1) }, GROW_SECONDS, NOW)
    ).toBe("growing");
  });

  it("is growing right up to (but not including) the grow deadline", () => {
    expect(
      getTileStatus(
        { cropId: "wheat", plantedAt: secondsAgo(GROW_SECONDS - 1), wateredAt: null },
        GROW_SECONDS,
        NOW
      )
    ).toBe("growing");
  });

  it("is ready once grow time has elapsed and the tile was watered", () => {
    expect(
      getTileStatus(
        { cropId: "wheat", plantedAt: secondsAgo(GROW_SECONDS), wateredAt: secondsAgo(1) },
        GROW_SECONDS,
        NOW
      )
    ).toBe("ready");
  });

  it("stays ready indefinitely - never expires once reached", () => {
    expect(
      getTileStatus(
        { cropId: "wheat", plantedAt: secondsAgo(GROW_SECONDS * 100), wateredAt: secondsAgo(GROW_SECONDS * 99) },
        GROW_SECONDS,
        NOW
      )
    ).toBe("ready");
  });

  it("is dead once grow time has elapsed and the tile was never watered", () => {
    expect(
      getTileStatus({ cropId: "wheat", plantedAt: secondsAgo(GROW_SECONDS), wateredAt: null }, GROW_SECONDS, NOW)
    ).toBe("dead");
  });

  it("clamps clock skew (plantedAt in the future) to elapsed=0 instead of going negative", () => {
    const future = new Date(NOW.getTime() + 60_000);
    expect(getTileStatus({ cropId: "wheat", plantedAt: future, wateredAt: null }, GROW_SECONDS, NOW)).toBe(
      "growing"
    );
  });

  it("accepts ISO string timestamps, not just Date objects", () => {
    expect(
      getTileStatus(
        { cropId: "wheat", plantedAt: secondsAgo(GROW_SECONDS).toISOString(), wateredAt: null },
        GROW_SECONDS,
        NOW
      )
    ).toBe("dead");
  });

  it("handles an extreme/very old plantedAt without throwing", () => {
    expect(
      getTileStatus({ cropId: "wheat", plantedAt: new Date(0), wateredAt: secondsAgo(1) }, GROW_SECONDS, NOW)
    ).toBe("ready");
  });

  it("is raided when pvpLockedUntil is in the future, taking priority over empty", () => {
    const lockedUntil = new Date(NOW.getTime() + 60_000);
    expect(
      getTileStatus({ cropId: null, plantedAt: null, wateredAt: null, pvpLockedUntil: lockedUntil }, GROW_SECONDS, NOW)
    ).toBe("raided");
  });

  it("falls back to empty once pvpLockedUntil has passed", () => {
    const lockedUntil = secondsAgo(1);
    expect(
      getTileStatus({ cropId: null, plantedAt: null, wateredAt: null, pvpLockedUntil: lockedUntil }, GROW_SECONDS, NOW)
    ).toBe("empty");
  });

  it("accepts an ISO string for pvpLockedUntil", () => {
    const lockedUntil = new Date(NOW.getTime() + 60_000).toISOString();
    expect(
      getTileStatus({ cropId: null, plantedAt: null, wateredAt: null, pvpLockedUntil: lockedUntil }, GROW_SECONDS, NOW)
    ).toBe("raided");
  });

  it("is empty, not raided, when pvpLockedUntil is absent", () => {
    expect(getTileStatus({ cropId: null, plantedAt: null, wateredAt: null }, GROW_SECONDS, NOW)).toBe("empty");
  });
});
