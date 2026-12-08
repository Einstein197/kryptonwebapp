import { describe, it, expect } from "vitest";
import { rollQuality, qualityXpMultiplier, qualitySellMultiplier, rollGambleOutcome } from "./quality-roll";

function fixedRng(value: number) {
  return () => value;
}

describe("rollQuality", () => {
  it("picks normal for the bottom of the range", () => {
    expect(rollQuality(fixedRng(0))).toBe("normal");
    expect(rollQuality(fixedRng(0.59))).toBe("normal");
  });

  it("picks good just at and above the normal/good boundary", () => {
    expect(rollQuality(fixedRng(0.6))).toBe("good");
    expect(rollQuality(fixedRng(0.84))).toBe("good");
  });

  it("picks excellent at and above the good/excellent boundary", () => {
    expect(rollQuality(fixedRng(0.85))).toBe("excellent");
    expect(rollQuality(fixedRng(0.96))).toBe("excellent");
  });

  it("picks golden at and above the excellent/golden boundary, up to the top of the range", () => {
    expect(rollQuality(fixedRng(0.97))).toBe("golden");
    expect(rollQuality(fixedRng(0.999999))).toBe("golden");
  });

  it("defaults to Math.random when no rng is injected", () => {
    const result = rollQuality();
    expect(["normal", "good", "excellent", "golden"]).toContain(result);
  });
});

describe("quality multipliers", () => {
  it("increase monotonically with quality for both xp and sell price", () => {
    const order: Array<"normal" | "good" | "excellent" | "golden"> = ["normal", "good", "excellent", "golden"];
    for (let i = 1; i < order.length; i++) {
      expect(qualityXpMultiplier(order[i])).toBeGreaterThan(qualityXpMultiplier(order[i - 1]));
      expect(qualitySellMultiplier(order[i])).toBeGreaterThan(qualitySellMultiplier(order[i - 1]));
    }
  });

  it("normal quality is a 1x multiplier (no bonus, no penalty)", () => {
    expect(qualityXpMultiplier("normal")).toBe(1);
    expect(qualitySellMultiplier("normal")).toBe(1);
  });
});

describe("rollGambleOutcome", () => {
  it("withers below the wither chance", () => {
    expect(rollGambleOutcome(0.4, fixedRng(0))).toBe("withered");
    expect(rollGambleOutcome(0.4, fixedRng(0.39))).toBe("withered");
  });

  it("jackpots at and above the wither chance, up to the top of the range", () => {
    expect(rollGambleOutcome(0.4, fixedRng(0.4))).toBe("jackpot");
    expect(rollGambleOutcome(0.4, fixedRng(0.999999))).toBe("jackpot");
  });

  it("defaults to Math.random when no rng is injected", () => {
    expect(["withered", "jackpot"]).toContain(rollGambleOutcome(0.4));
  });
});
