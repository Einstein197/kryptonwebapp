"use client";

import { useEffect, useState } from "react";

const MOVE_INTERVAL_MS = 2500;

// Purely cosmetic - picks a filled tile to "work on" every few seconds and
// animates toward it via a left/top percentage transition. Parks just
// outside the top-right corner of the grid when there's nothing to do.
export function FarmerWalker({
  gridSize,
  avatarEmoji,
  filledTileIndexes,
}: {
  gridSize: number;
  avatarEmoji: string;
  filledTileIndexes: number[];
}) {
  const [chosenIndex, setChosenIndex] = useState<number | null>(null);
  // Derived, not mirrored in an effect: falls back to the first filled
  // tile whenever the previously chosen one stops being filled (harvested,
  // cleared, or this is the very first render).
  const targetIndex = chosenIndex !== null && filledTileIndexes.includes(chosenIndex) ? chosenIndex : (filledTileIndexes[0] ?? null);

  useEffect(() => {
    if (filledTileIndexes.length === 0) return;
    const interval = setInterval(() => {
      setChosenIndex((prev) => {
        const pool = filledTileIndexes.filter((i) => i !== prev);
        return pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : filledTileIndexes[0];
      });
    }, MOVE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [filledTileIndexes]);

  const parked = targetIndex === null;
  const row = parked ? 0 : Math.floor(targetIndex / gridSize);
  const col = parked ? gridSize - 1 : targetIndex % gridSize;
  // Offset toward the tile's top-left corner instead of dead-center, so he
  // doesn't sit glued directly on top of the crop's own emoji.
  const leftPercent = parked ? 100 : ((col + 0.12) / gridSize) * 100;
  const topPercent = parked ? -8 : ((row + 0.12) / gridSize) * 100;

  return (
    <div
      className="pointer-events-none absolute z-10 transition-all duration-1000 ease-in-out"
      style={{ left: `${leftPercent}%`, top: `${topPercent}%`, transform: "translate(-50%, -50%)" }}
      aria-hidden="true"
    >
      <span className="animate-farmer-bob block text-xl drop-shadow">{avatarEmoji}</span>
    </div>
  );
}
