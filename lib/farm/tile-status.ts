// Pure, no I/O. Status is always derived - never stored - so the DB can
// never hold a stale/drifted status (see farm_tiles in the farm_schema
// migration). Mirrors the exact rule applied server-side in the
// harvest_tile/grant_farm_ad_reward SQL functions:
//   - elapsed < growSeconds           -> "growing" (still has time to water)
//   - elapsed >= growSeconds, watered -> "ready" (never expires once reached)
//   - elapsed >= growSeconds, !watered -> "dead" (wilted - never watered in time)
// A PVP raid clears cropId/plantedAt/wateredAt and sets pvpLockedUntil
// (attack_pvp_target() in 20261121100000_pvp.sql) - "raided" takes
// priority over "empty" while that lock is still in the future.

export type TileStatus = "empty" | "growing" | "ready" | "dead" | "raided";

export interface TileLike {
  cropId: string | null;
  plantedAt: Date | string | null;
  wateredAt: Date | string | null;
  pvpLockedUntil?: Date | string | null;
}

export function getTileStatus(tile: TileLike, growSeconds: number, now: Date = new Date()): TileStatus {
  if (!tile.cropId || !tile.plantedAt) {
    if (tile.pvpLockedUntil && new Date(tile.pvpLockedUntil).getTime() > now.getTime()) return "raided";
    return "empty";
  }

  const plantedAt = new Date(tile.plantedAt);
  const elapsedSeconds = Math.max(0, (now.getTime() - plantedAt.getTime()) / 1000);

  if (elapsedSeconds < growSeconds) return "growing";
  return tile.wateredAt ? "ready" : "dead";
}
