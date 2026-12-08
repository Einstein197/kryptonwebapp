import { describe, expect, it } from "vitest";
import { farmXpLevelThreshold, xpProgress } from "./xp";

describe("farmXpLevelThreshold", () => {
  it("is 0 below level 1", () => {
    expect(farmXpLevelThreshold(0)).toBe(0);
  });

  it("ramps each level by the configured ratio, rounded", () => {
    expect(farmXpLevelThreshold(1)).toBe(250);
    expect(farmXpLevelThreshold(2)).toBe(550);
    expect(farmXpLevelThreshold(3)).toBe(910);
  });

  it("plateaus at a flat 750,000 xp/level from level 45 onward", () => {
    expect(farmXpLevelThreshold(44)).toBe(3_808_398); // still the geometric curve
    expect(farmXpLevelThreshold(45)).toBe(4_558_398); // first flat-cost level: +750,000
    expect(farmXpLevelThreshold(46)).toBe(5_308_398); // another flat +750,000
    expect(farmXpLevelThreshold(46) - farmXpLevelThreshold(45)).toBe(750_000);
  });

  it("stays linear far past the plateau instead of blowing up", () => {
    expect(farmXpLevelThreshold(100)).toBe(45_808_398);
    expect(farmXpLevelThreshold(500)).toBe(345_808_398);
    expect(farmXpLevelThreshold(1000)).toBe(720_808_398);
  });
});

describe("xpProgress", () => {
  it("reports progress within level 1", () => {
    expect(xpProgress(1, 0)).toEqual({ current: 0, required: 250 });
    expect(xpProgress(1, 150)).toEqual({ current: 150, required: 250 });
  });

  it("resets progress right after crossing into a new level", () => {
    expect(xpProgress(2, 250)).toEqual({ current: 0, required: 300 });
    expect(xpProgress(3, 879)).toEqual({ current: 329, required: 360 });
  });
});
