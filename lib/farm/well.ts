// Pure. Mirrors the server-authoritative accrual in the
// collect_well_water() SQL function exactly.

export function wellProductionPerHour(level: number): number {
  return Math.round(3 * Math.pow(1.6, level - 1));
}

export interface AccrueWaterParams {
  level: number;
  lastCollectedAt: Date | string;
  capacity: number;
  currentAmount: number;
  now?: Date;
}

export interface AccrueWaterResult {
  amount: number;
  collectedAt: Date;
}

// Seconds until the well's *next* whole unit of water lands, for a
// "next in 00:00" countdown. Separate from accrueWater because the
// server only ever floors whole units on collection, but the countdown
// needs the continuous (unfloored) time-to-next-integer.
export function secondsUntilNextUnit(level: number, lastCollectedAt: Date | string, now: Date = new Date()): number {
  const rate = wellProductionPerHour(level);
  if (rate <= 0) return Infinity;
  const lastCollected = new Date(lastCollectedAt);
  const elapsedHours = Math.max(0, (now.getTime() - lastCollected.getTime()) / (1000 * 60 * 60));
  const unitsSoFar = elapsedHours * rate;
  const nextUnitAtHours = (Math.floor(unitsSoFar) + 1) / rate;
  return Math.max(0, Math.round((nextUnitAtHours - elapsedHours) * 3600));
}

export function accrueWater({
  level,
  lastCollectedAt,
  capacity,
  currentAmount,
  now = new Date(),
}: AccrueWaterParams): AccrueWaterResult {
  const lastCollected = new Date(lastCollectedAt);
  const elapsedHours = Math.max(0, (now.getTime() - lastCollected.getTime()) / (1000 * 60 * 60));
  const produced = Math.floor(elapsedHours * wellProductionPerHour(level));
  const amount = Math.min(capacity, currentAmount + produced);
  return { amount, collectedAt: now };
}
