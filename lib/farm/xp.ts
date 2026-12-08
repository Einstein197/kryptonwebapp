// Mirrors the xp curve hardcoded inside the farm_xp_level_threshold() SQL
// function (kept in sync manually): level 1 costs FARM_XP_BASE xp, and
// each level after that costs FARM_XP_RATIO times the previous level's
// cost, rounded to the nearest integer at every step, up to
// FARM_XP_PLATEAU_START_LEVEL - from there on every level costs the flat
// FARM_XP_PLATEAU_COST forever (the geometric curve alone would make
// level 100 cost ~17.25 billion xp, which is unreachable, not just hard).
export const FARM_XP_BASE = 250;
export const FARM_XP_RATIO = 1.2;
export const FARM_XP_PLATEAU_START_LEVEL = 45;
export const FARM_XP_PLATEAU_COST = 750_000;

export function farmXpLevelThreshold(level: number): number {
  if (level <= 0) return 0;
  let total = 0;
  for (let i = 1; i <= level; i++) {
    total += i < FARM_XP_PLATEAU_START_LEVEL ? Math.round(FARM_XP_BASE * Math.pow(FARM_XP_RATIO, i - 1)) : FARM_XP_PLATEAU_COST;
  }
  return total;
}

export function xpProgress(level: number, xp: number): { current: number; required: number } {
  const previousThreshold = farmXpLevelThreshold(level - 1);
  const nextThreshold = farmXpLevelThreshold(level);
  return { current: xp - previousThreshold, required: nextThreshold - previousThreshold };
}
