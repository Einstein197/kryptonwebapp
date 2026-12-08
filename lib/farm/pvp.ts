// Pure. Mirrors the server-authoritative PVP math in
// pvp_tier_for_rating()/accrue_pvp_attack_energy()/attack_pvp_target()
// (supabase/migrations/20261121100000_pvp.sql) exactly - these functions
// exist to unit-test the shape of those formulas with deterministic
// inputs/injected RNG, same convention as quality-roll.ts and well.ts.

export type Rng = () => number;

export interface PvpTierInfo {
  tier: number;
  name: string;
  emoji: string;
  minRating: number;
  // Generated via Higgsfield, served through next/image - see
  // public/pvp/badges/. Emoji above stays as the alt-text/inline-text
  // fallback (e.g. "Lv.12 - 💎 Diamond").
  badgeImage: string;
}

export const PVP_TIERS: PvpTierInfo[] = [
  { tier: 1, name: "Wood", emoji: "🪵", minRating: 0, badgeImage: "/pvp/badges/wood.png" },
  { tier: 2, name: "Bronze", emoji: "🥉", minRating: 400, badgeImage: "/pvp/badges/bronze.png" },
  { tier: 3, name: "Silver", emoji: "🥈", minRating: 800, badgeImage: "/pvp/badges/silver.png" },
  { tier: 4, name: "Gold", emoji: "🥇", minRating: 1200, badgeImage: "/pvp/badges/gold.png" },
  { tier: 5, name: "Platinum", emoji: "💍", minRating: 1600, badgeImage: "/pvp/badges/platinum.png" },
  { tier: 6, name: "Diamond", emoji: "💎", minRating: 2000, badgeImage: "/pvp/badges/diamond.png" },
  { tier: 7, name: "Master", emoji: "🔮", minRating: 2400, badgeImage: "/pvp/badges/master.png" },
  { tier: 8, name: "Grandmaster", emoji: "🏅", minRating: 2800, badgeImage: "/pvp/badges/grandmaster.png" },
  { tier: 9, name: "Champion", emoji: "🏆", minRating: 3200, badgeImage: "/pvp/badges/champion.png" },
  { tier: 10, name: "Legend", emoji: "👑", minRating: 3600, badgeImage: "/pvp/badges/legend.png" },
];

export function pvpTierForRating(rating: number): number {
  let tier = PVP_TIERS[0].tier;
  for (const info of PVP_TIERS) {
    if (info.minRating <= rating) tier = info.tier;
  }
  return tier;
}

export function pvpTierInfo(tier: number): PvpTierInfo {
  return PVP_TIERS.find((info) => info.tier === tier) ?? PVP_TIERS[0];
}

export function pvpBasePower(level: number, gridSize: number): number {
  return 10 + level * 2 + gridSize * 3;
}

export function pvpPower(basePower: number, flatBonus: number, percentBonus: number): number {
  return (basePower + flatBonus) * (1 + percentBonus);
}

export function pvpWinProbability(attackerPower: number, defenderPower: number): number {
  return attackerPower / (attackerPower + defenderPower);
}

export function rollPvpAttackerWins(pAttackerWin: number, rng: Rng = Math.random): boolean {
  return rng() < pAttackerWin;
}

export function pvpPowerBucket(myPower: number, targetPower: number): "weak" | "even" | "strong" {
  const ratio = myPower / targetPower;
  if (ratio > 1.2) return "strong";
  if (ratio < 0.83) return "weak";
  return "even";
}

const PVP_ELO_K = 32;

/** Standard chess-ELO rating delta from the attacker's perspective. */
export function pvpEloRatingDelta(attackerRating: number, defenderRating: number, attackerWon: boolean): number {
  const expectedAttacker = 1 / (1 + Math.pow(10, (defenderRating - attackerRating) / 400));
  const actualAttacker = attackerWon ? 1 : 0;
  return Math.round(PVP_ELO_K * (actualAttacker - expectedAttacker));
}

const PVP_LOOT_BASE_PCT = 0.08;
const PVP_LOOT_TIER_GAP_PCT = 0.04;
const PVP_LOOT_MAX_TIER_GAP_BONUS = 0.24;
const PVP_LOOT_FLOOR_COINS = 20;
const PVP_LOOT_CAP_COINS = 2000;
const PVP_WAR_INSURANCE_COIN_CAP = 50;

export function pvpLootPercent(attackerTier: number, defenderTier: number): number {
  const gap = Math.max(0, defenderTier - attackerTier);
  return PVP_LOOT_BASE_PCT + Math.min(PVP_LOOT_MAX_TIER_GAP_BONUS, PVP_LOOT_TIER_GAP_PCT * gap);
}

export function pvpLootCoins(
  defenderCoins: number,
  lootPercent: number,
  opts: { insuranceActive?: boolean } = {}
): number {
  if (defenderCoins <= 0) return 0;
  let loot = Math.floor(defenderCoins * lootPercent);
  if (loot < PVP_LOOT_FLOOR_COINS) loot = PVP_LOOT_FLOOR_COINS;
  loot = Math.min(loot, defenderCoins, PVP_LOOT_CAP_COINS);
  if (opts.insuranceActive) loot = Math.min(loot, PVP_WAR_INSURANCE_COIN_CAP);
  return loot;
}

export function pvpRaidPercent(hasSiegeKit1: boolean, hasSiegeKit2: boolean): number {
  if (hasSiegeKit2) return 0.5;
  if (hasSiegeKit1) return 0.4;
  return 0.3;
}

export function pvpTilesToRaid(occupiedCount: number, raidPercent: number): number {
  if (occupiedCount <= 0) return 0;
  return Math.min(occupiedCount, Math.max(1, Math.ceil(occupiedCount * raidPercent)));
}

export function pvpCaretakerRaidLockHours(hasCaretaker1: boolean, hasCaretaker2: boolean): number {
  if (hasCaretaker2) return 1.5;
  if (hasCaretaker1) return 2.25;
  return 3;
}

export function pvpAnimalKillChance(hasSiegeKit1: boolean, hasSiegeKit2: boolean): number {
  if (hasSiegeKit2) return 1;
  if (hasSiegeKit1) return 0.75;
  return 0.5;
}

const PVP_ANIMAL_KILL_MIN_OWNED = 3;

export function pvpAnimalKillEligible(ownedAnimalCount: number): boolean {
  return ownedAnimalCount >= PVP_ANIMAL_KILL_MIN_OWNED;
}

export function pvpXpReward(defenderTier: number): number {
  return 20 * defenderTier;
}

const PVP_ATTACK_ENERGY_MAX = 5;
const PVP_ATTACK_ENERGY_UNIT_SECONDS = 7200;

export interface AccruePvpAttackEnergyParams {
  energy: number;
  updatedAt: Date | string;
  now?: Date;
}

export interface AccruePvpAttackEnergyResult {
  energy: number;
  updatedAt: Date;
}

// Whole-unit advancement, partial progress preserved - same idiom as
// well.ts's accrueWater.
export function accruePvpAttackEnergy({
  energy,
  updatedAt,
  now = new Date(),
}: AccruePvpAttackEnergyParams): AccruePvpAttackEnergyResult {
  const last = new Date(updatedAt);
  const elapsedSeconds = Math.max(0, (now.getTime() - last.getTime()) / 1000);
  const elapsedUnits = Math.floor(elapsedSeconds / PVP_ATTACK_ENERGY_UNIT_SECONDS);

  if (elapsedUnits <= 0 || energy >= PVP_ATTACK_ENERGY_MAX) {
    return { energy, updatedAt: last };
  }

  const newEnergy = Math.min(PVP_ATTACK_ENERGY_MAX, energy + elapsedUnits);
  const newUpdatedAt = new Date(last.getTime() + elapsedUnits * PVP_ATTACK_ENERGY_UNIT_SECONDS * 1000);
  return { energy: newEnergy, updatedAt: newUpdatedAt };
}

export function secondsUntilNextPvpAttackEnergy(
  energy: number,
  updatedAt: Date | string,
  now: Date = new Date()
): number {
  if (energy >= PVP_ATTACK_ENERGY_MAX) return Infinity;
  const last = new Date(updatedAt);
  const elapsedSeconds = Math.max(0, (now.getTime() - last.getTime()) / 1000);
  const unitsSoFar = elapsedSeconds / PVP_ATTACK_ENERGY_UNIT_SECONDS;
  const nextUnitAtSeconds = (Math.floor(unitsSoFar) + 1) * PVP_ATTACK_ENERGY_UNIT_SECONDS;
  return Math.max(0, Math.round(nextUnitAtSeconds - elapsedSeconds));
}
