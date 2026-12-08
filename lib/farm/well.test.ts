import { describe, it, expect } from "vitest";
import { wellProductionPerHour, accrueWater, secondsUntilNextUnit } from "./well";

describe("wellProductionPerHour", () => {
  it("produces 3/hour at level 1", () => {
    expect(wellProductionPerHour(1)).toBe(3);
  });

  it("scales exponentially (x1.6 per level), rounded to the nearest integer", () => {
    expect(wellProductionPerHour(2)).toBe(5); // round(3 * 1.6) = 5
    expect(wellProductionPerHour(3)).toBe(8); // round(3 * 1.6^2) = round(7.68) = 8
  });
});

describe("accrueWater", () => {
  const NOW = new Date("2026-11-13T12:00:00.000Z");

  it("adds nothing when no time has passed", () => {
    const result = accrueWater({
      level: 1,
      lastCollectedAt: NOW,
      capacity: 20,
      currentAmount: 10,
      now: NOW,
    });
    expect(result.amount).toBe(10);
  });

  it("accrues production proportional to elapsed hours", () => {
    const oneHourAgo = new Date(NOW.getTime() - 60 * 60 * 1000);
    const result = accrueWater({
      level: 1,
      lastCollectedAt: oneHourAgo,
      capacity: 20,
      currentAmount: 10,
      now: NOW,
    });
    expect(result.amount).toBe(13); // 10 + floor(1 * 3)
  });

  it("caps accrual at capacity", () => {
    const manyHoursAgo = new Date(NOW.getTime() - 10 * 60 * 60 * 1000);
    const result = accrueWater({
      level: 1,
      lastCollectedAt: manyHoursAgo,
      capacity: 20,
      currentAmount: 10,
      now: NOW,
    });
    expect(result.amount).toBe(20);
  });

  it("clamps clock skew (lastCollectedAt in the future) to zero accrual instead of going negative", () => {
    const future = new Date(NOW.getTime() + 60 * 60 * 1000);
    const result = accrueWater({
      level: 1,
      lastCollectedAt: future,
      capacity: 20,
      currentAmount: 10,
      now: NOW,
    });
    expect(result.amount).toBe(10);
  });

  it("accepts an ISO string for lastCollectedAt", () => {
    const oneHourAgo = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
    const result = accrueWater({ level: 1, lastCollectedAt: oneHourAgo, capacity: 20, currentAmount: 10, now: NOW });
    expect(result.amount).toBe(13);
  });

  it("handles a very old lastCollectedAt (long-idle player) without overflowing", () => {
    const result = accrueWater({
      level: 5,
      lastCollectedAt: new Date(0),
      capacity: 999999,
      currentAmount: 0,
      now: NOW,
    });
    expect(result.amount).toBeGreaterThan(0);
    expect(Number.isFinite(result.amount)).toBe(true);
  });
});

describe("secondsUntilNextUnit", () => {
  const NOW = new Date("2026-11-13T12:00:00.000Z");
  // Level 1 produces 3/hour -> one unit every 1200 seconds.

  it("counts down the full interval right after a collection", () => {
    expect(secondsUntilNextUnit(1, NOW, NOW)).toBe(1200);
  });

  it("counts down the remaining time partway through the interval", () => {
    const partway = new Date(NOW.getTime() - 600 * 1000);
    expect(secondsUntilNextUnit(1, partway, NOW)).toBe(600);
  });

  it("resets to a full interval right as a unit lands", () => {
    const exactlyOneUnitAgo = new Date(NOW.getTime() - 1200 * 1000);
    expect(secondsUntilNextUnit(1, exactlyOneUnitAgo, NOW)).toBe(1200);
  });

  it("clamps clock skew (lastCollectedAt in the future) to the full interval", () => {
    const future = new Date(NOW.getTime() + 60 * 60 * 1000);
    expect(secondsUntilNextUnit(1, future, NOW)).toBe(1200);
  });
});
