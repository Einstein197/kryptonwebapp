import { describe, it, expect } from "vitest";
import {
  pvpTierForRating,
  pvpBasePower,
  pvpPower,
  pvpWinProbability,
  rollPvpAttackerWins,
  pvpPowerBucket,
  pvpEloRatingDelta,
  pvpLootPercent,
  pvpLootCoins,
  pvpRaidPercent,
  pvpTilesToRaid,
  pvpCaretakerRaidLockHours,
  pvpAnimalKillChance,
  pvpAnimalKillEligible,
  pvpXpReward,
  accruePvpAttackEnergy,
  secondsUntilNextPvpAttackEnergy,
} from "./pvp";

describe("pvpTierForRating", () => {
  it("is tier 1 (Wood) at rating 0", () => {
    expect(pvpTierForRating(0)).toBe(1);
  });

  it("stays in the lower tier right up to the boundary", () => {
    expect(pvpTierForRating(399)).toBe(1);
    expect(pvpTierForRating(799)).toBe(2);
    expect(pvpTierForRating(1199)).toBe(3);
    expect(pvpTierForRating(1599)).toBe(4);
    expect(pvpTierForRating(1999)).toBe(5);
    expect(pvpTierForRating(2399)).toBe(6);
    expect(pvpTierForRating(2799)).toBe(7);
    expect(pvpTierForRating(3199)).toBe(8);
    expect(pvpTierForRating(3599)).toBe(9);
  });

  it("advances to the next tier exactly at each threshold", () => {
    expect(pvpTierForRating(400)).toBe(2);
    expect(pvpTierForRating(800)).toBe(3);
    expect(pvpTierForRating(1200)).toBe(4);
    expect(pvpTierForRating(1600)).toBe(5);
    expect(pvpTierForRating(2000)).toBe(6);
    expect(pvpTierForRating(2400)).toBe(7);
    expect(pvpTierForRating(2800)).toBe(8);
    expect(pvpTierForRating(3200)).toBe(9);
    expect(pvpTierForRating(3600)).toBe(10);
  });

  it("caps at tier 10 (Legend) for very high ratings", () => {
    expect(pvpTierForRating(10000)).toBe(10);
  });

  it("clamps negative/zero ratings to tier 1", () => {
    expect(pvpTierForRating(-50)).toBe(1);
  });
});

describe("pvpBasePower / pvpPower", () => {
  it("computes base power from level and grid size", () => {
    expect(pvpBasePower(1, 3)).toBe(10 + 1 * 2 + 3 * 3); // 21
  });

  it("applies flat then percent bonuses multiplicatively", () => {
    expect(pvpPower(100, 20, 0.25)).toBe(150); // (100+20)*1.25
  });
});

describe("pvpWinProbability / rollPvpAttackerWins", () => {
  it("is 0.5 when powers are equal", () => {
    expect(pvpWinProbability(100, 100)).toBeCloseTo(0.5);
  });

  it("favors the stronger side", () => {
    expect(pvpWinProbability(300, 100)).toBeCloseTo(0.75);
  });

  it("rolls deterministically via an injected rng", () => {
    expect(rollPvpAttackerWins(0.5, () => 0.4)).toBe(true);
    expect(rollPvpAttackerWins(0.5, () => 0.6)).toBe(false);
  });
});

describe("pvpPowerBucket", () => {
  it("buckets strong/even/weak around the target's power", () => {
    expect(pvpPowerBucket(130, 100)).toBe("strong");
    expect(pvpPowerBucket(100, 100)).toBe("even");
    expect(pvpPowerBucket(70, 100)).toBe("weak");
  });
});

describe("pvpEloRatingDelta", () => {
  it("awards +16/-16 for an even win/loss at equal ratings (K=32)", () => {
    expect(pvpEloRatingDelta(1000, 1000, true)).toBe(16);
    expect(pvpEloRatingDelta(1000, 1000, false)).toBe(-16);
  });

  it("awards a much bigger swing for an upset win (low rating beats high rating)", () => {
    const upsetDelta = pvpEloRatingDelta(400, 2000, true);
    const mirrorDelta = pvpEloRatingDelta(1000, 1000, true);
    expect(upsetDelta).toBeGreaterThan(mirrorDelta);
    expect(upsetDelta).toBeCloseTo(32, 0);
  });

  it("is symmetric: attacker's delta is the negation of the defender's own delta", () => {
    const attackerWon = true;
    const attackerDelta = pvpEloRatingDelta(1200, 900, attackerWon);
    const defenderDelta = pvpEloRatingDelta(900, 1200, !attackerWon);
    expect(defenderDelta).toBe(-attackerDelta);
  });
});

describe("pvpLootPercent / pvpLootCoins", () => {
  it("is just the base percent at equal tiers", () => {
    expect(pvpLootPercent(3, 3)).toBeCloseTo(0.08);
  });

  it("adds 4% per tier gap, capped at +24%", () => {
    expect(pvpLootPercent(1, 3)).toBeCloseTo(0.16); // 0.08 + 0.04*2
    expect(pvpLootPercent(1, 10)).toBeCloseTo(0.32); // 0.08 + min(0.24, 0.04*9)
  });

  it("never gives a negative bonus when attacking downward (same-tier rule prevents this in practice)", () => {
    expect(pvpLootPercent(5, 2)).toBeCloseTo(0.08);
  });

  it("floors loot at 20 coins when the defender has any coins", () => {
    expect(pvpLootCoins(100, 0.08)).toBe(20);
  });

  it("is 0 when the defender has no coins", () => {
    expect(pvpLootCoins(0, 0.32)).toBe(0);
  });

  it("caps loot at 2000 coins", () => {
    expect(pvpLootCoins(1_000_000, 0.32)).toBe(2000);
  });

  it("never loots more than the defender actually has", () => {
    expect(pvpLootCoins(15, 0.32)).toBe(15);
  });

  it("caps loot at 50 coins when War Insurance is active", () => {
    expect(pvpLootCoins(100_000, 0.32, { insuranceActive: true })).toBe(50);
  });
});

describe("pvpRaidPercent / pvpTilesToRaid", () => {
  it("is 30% with no Siege Kit, 40%/50% with tiers I/II", () => {
    expect(pvpRaidPercent(false, false)).toBeCloseTo(0.3);
    expect(pvpRaidPercent(true, false)).toBeCloseTo(0.4);
    expect(pvpRaidPercent(true, true)).toBeCloseTo(0.5);
  });

  it("raids at least 1 tile if any are occupied, rounded up", () => {
    expect(pvpTilesToRaid(1, 0.3)).toBe(1);
    expect(pvpTilesToRaid(2, 0.3)).toBe(1);
    expect(pvpTilesToRaid(10, 0.3)).toBe(3);
  });

  it("raids 0 tiles when nothing is occupied", () => {
    expect(pvpTilesToRaid(0, 0.5)).toBe(0);
  });

  it("never raids more tiles than are occupied", () => {
    expect(pvpTilesToRaid(2, 0.5)).toBe(1);
  });
});

describe("pvpCaretakerRaidLockHours", () => {
  it("is 3h with no Caretaker, shortened by tiers I/II", () => {
    expect(pvpCaretakerRaidLockHours(false, false)).toBe(3);
    expect(pvpCaretakerRaidLockHours(true, false)).toBe(2.25);
    expect(pvpCaretakerRaidLockHours(true, true)).toBe(1.5);
  });
});

describe("pvpAnimalKillChance / pvpAnimalKillEligible", () => {
  it("is 50% with no Siege Kit, 75%/100% with tiers I/II", () => {
    expect(pvpAnimalKillChance(false, false)).toBe(0.5);
    expect(pvpAnimalKillChance(true, false)).toBe(0.75);
    expect(pvpAnimalKillChance(true, true)).toBe(1);
  });

  it("requires at least 3 owned animals", () => {
    expect(pvpAnimalKillEligible(2)).toBe(false);
    expect(pvpAnimalKillEligible(3)).toBe(true);
  });
});

describe("pvpXpReward", () => {
  it("is 20 per defender tier", () => {
    expect(pvpXpReward(1)).toBe(20);
    expect(pvpXpReward(10)).toBe(200);
  });
});

describe("accruePvpAttackEnergy", () => {
  const NOW = new Date("2026-11-21T12:00:00.000Z");

  it("adds nothing when no time has passed", () => {
    const result = accruePvpAttackEnergy({ energy: 2, updatedAt: NOW, now: NOW });
    expect(result.energy).toBe(2);
  });

  it("adds 1 unit per 2 hours elapsed", () => {
    const twoHoursAgo = new Date(NOW.getTime() - 2 * 60 * 60 * 1000);
    const result = accruePvpAttackEnergy({ energy: 2, updatedAt: twoHoursAgo, now: NOW });
    expect(result.energy).toBe(3);
  });

  it("caps at 5 and advances the timestamp only by whole consumed units (partial progress preserved)", () => {
    const fiveHoursAgo = new Date(NOW.getTime() - 5 * 60 * 60 * 1000);
    const result = accruePvpAttackEnergy({ energy: 3, updatedAt: fiveHoursAgo, now: NOW });
    expect(result.energy).toBe(5);
    // Only 2 whole 2h units were consumed (energy capped at +2 from 3->5),
    // so the timestamp advances by 4h, not the full 5h elapsed.
    expect(result.updatedAt.getTime()).toBe(fiveHoursAgo.getTime() + 2 * 2 * 60 * 60 * 1000);
  });

  it("does not advance the timestamp at all once already at max energy", () => {
    const fiveHoursAgo = new Date(NOW.getTime() - 5 * 60 * 60 * 1000);
    const result = accruePvpAttackEnergy({ energy: 5, updatedAt: fiveHoursAgo, now: NOW });
    expect(result.energy).toBe(5);
    expect(result.updatedAt.getTime()).toBe(fiveHoursAgo.getTime());
  });

  it("clamps clock skew (updatedAt in the future) to zero accrual", () => {
    const future = new Date(NOW.getTime() + 60 * 60 * 1000);
    const result = accruePvpAttackEnergy({ energy: 2, updatedAt: future, now: NOW });
    expect(result.energy).toBe(2);
  });

  it("accepts an ISO string for updatedAt", () => {
    const twoHoursAgo = new Date(NOW.getTime() - 2 * 60 * 60 * 1000).toISOString();
    const result = accruePvpAttackEnergy({ energy: 0, updatedAt: twoHoursAgo, now: NOW });
    expect(result.energy).toBe(1);
  });

  it("handles a very old updatedAt (long-idle player) without overflowing", () => {
    const result = accruePvpAttackEnergy({ energy: 0, updatedAt: new Date(0), now: NOW });
    expect(result.energy).toBe(5);
    expect(Number.isFinite(result.updatedAt.getTime())).toBe(true);
  });
});

describe("secondsUntilNextPvpAttackEnergy", () => {
  const NOW = new Date("2026-11-21T12:00:00.000Z");

  it("counts down the full 2h interval right after a regen", () => {
    expect(secondsUntilNextPvpAttackEnergy(2, NOW, NOW)).toBe(7200);
  });

  it("counts down the remaining time partway through the interval", () => {
    const partway = new Date(NOW.getTime() - 3600 * 1000);
    expect(secondsUntilNextPvpAttackEnergy(2, partway, NOW)).toBe(3600);
  });

  it("is infinite once energy is already at max", () => {
    expect(secondsUntilNextPvpAttackEnergy(5, NOW, NOW)).toBe(Infinity);
  });

  it("clamps clock skew (updatedAt in the future) to the full interval", () => {
    const future = new Date(NOW.getTime() + 60 * 60 * 1000);
    expect(secondsUntilNextPvpAttackEnergy(2, future, NOW)).toBe(7200);
  });
});
