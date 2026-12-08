// Pure. Mirrors the server-authoritative roll in the harvest_tile() SQL
// function exactly (weights kept in sync manually - this module exists to
// unit-test the roll's *shape* with a deterministic injected RNG; the real
// roll happens in Postgres via random()).

export type Quality = "normal" | "good" | "excellent" | "golden";
export type Rng = () => number;

const XP_MULTIPLIER: Record<Quality, number> = {
  normal: 1,
  good: 1.2,
  excellent: 1.5,
  golden: 2.5,
};

const SELL_MULTIPLIER: Record<Quality, number> = {
  normal: 1,
  good: 1.1,
  excellent: 1.25,
  golden: 1.5,
};

export function rollQuality(rng: Rng = Math.random): Quality {
  const roll = rng();
  if (roll < 0.6) return "normal";
  if (roll < 0.85) return "good";
  if (roll < 0.97) return "excellent";
  return "golden";
}

export function qualityXpMultiplier(quality: Quality): number {
  return XP_MULTIPLIER[quality];
}

export function qualitySellMultiplier(quality: Quality): number {
  return SELL_MULTIPLIER[quality];
}

// Mirrors harvest_tile()'s gamble-crop branch (kept in sync manually,
// same reasoning as rollQuality above). A gamble crop skips the normal
// quality ladder entirely - this is a one-shot wither-or-jackpot bet.
export type GambleOutcome = "withered" | "jackpot";

export function rollGambleOutcome(witherChance: number, rng: Rng = Math.random): GambleOutcome {
  return rng() < witherChance ? "withered" : "jackpot";
}
