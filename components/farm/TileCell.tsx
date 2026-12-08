"use client";

import { useEffect, useState } from "react";
import type { FarmTileView, CropType } from "@/lib/farm/types";
import { getTileStatus } from "@/lib/farm/tile-status";

const STATUS_BG: Record<FarmTileView["status"], string> = {
  empty: "bg-brand-green-soft",
  growing: "bg-tile-navy/10",
  ready: "bg-brand-gold-light",
  dead: "bg-tile-pink/20",
  raided: "bg-tile-pink/30",
};

function growthProgress(plantedAt: string | null, growSeconds: number | undefined, now: number): number {
  if (!plantedAt || !growSeconds) return 0;
  const elapsedSeconds = Math.max(0, (now - new Date(plantedAt).getTime()) / 1000);
  return Math.min(1, elapsedSeconds / growSeconds);
}

// Fills the tile in 3 steps of 3 icons each (33% -> 66% -> 100%), so a
// plot looks increasingly planted as it grows instead of showing a
// single fading icon the whole time.
function filledIconCount(progress: number): number {
  if (progress <= 0) return 0;
  const stage = Math.min(2, Math.floor(progress / (1 / 3)));
  return (stage + 1) * 3;
}

export function TileCell({
  tile,
  crop,
  selected,
  onSelect,
}: {
  tile: FarmTileView;
  crop: CropType | undefined;
  selected: boolean;
  onSelect: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());

  // Re-derive status from the clock instead of trusting the server
  // snapshot's `status` field: without this, a tile that finishes
  // growing between fetches stays stuck showing "growing" until the
  // next reload (e.g. a manual refresh).
  const status = getTileStatus(
    { cropId: tile.cropId, plantedAt: tile.plantedAt, wateredAt: tile.wateredAt, pvpLockedUntil: tile.pvpLockedUntil },
    crop?.growSeconds ?? 0,
    new Date(now)
  );

  useEffect(() => {
    if (status !== "growing" && status !== "raided") return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [status]);

  const progress = status === "growing" ? growthProgress(tile.plantedAt, crop?.growSeconds, now) : 0;
  const filledCount = status === "growing" ? filledIconCount(progress) : 9;
  const cellEmoji = status === "dead" ? "🥀" : status === "raided" ? "🔥" : (crop?.emoji ?? "🌱");

  return (
    <button
      onClick={onSelect}
      className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-lg text-xl transition ${STATUS_BG[status]} ${
        selected ? "ring-2 ring-brand-green" : ""
      }`}
    >
      {status === "empty" ? (
        <span className="text-ink-soft text-sm">+</span>
      ) : (
        <div className="grid grid-cols-3 place-items-center gap-0.5 p-1">
          {Array.from({ length: 9 }, (_, i) => (
            <span
              key={i}
              className={`text-[11px] leading-none transition-opacity ${
                i < filledCount ? (status === "growing" ? "opacity-60" : "opacity-100") : "opacity-0"
              }`}
            >
              {cellEmoji}
            </span>
          ))}
        </div>
      )}

      {status === "growing" && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/10">
          <div className="h-full bg-brand-green transition-all" style={{ width: `${progress * 100}%` }} />
        </div>
      )}

      {status === "growing" && !tile.wateredAt && (
        <span className="animate-pulse absolute right-0.5 top-0.5 text-[10px]" title="Needs water">
          💧
        </span>
      )}
    </button>
  );
}
