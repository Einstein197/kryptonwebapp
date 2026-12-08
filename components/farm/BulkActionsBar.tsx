"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { WatchAdButton } from "@/components/WatchAdButton";
import type { CropType } from "@/lib/farm/types";

const BULK_BUTTON =
  "rounded-full bg-brand-green-soft px-2 py-2.5 text-xs font-semibold text-brand-green-dark disabled:opacity-40";

const HARVEST_ERROR_LABELS: Record<string, string> = {
  no_ready_tiles: "Nothing ready to harvest yet.",
};

const PLANT_ERROR_LABELS: Record<string, string> = {
  no_empty_tiles: "No empty tiles to plant.",
  insufficient_coins: "Not enough coins to plant any tile.",
  level_too_low: "Your level is too low for that crop.",
};

const WATER_ERROR_LABELS: Record<string, string> = {
  no_tiles_to_water: "Nothing needs water right now.",
  out_of_water: "Out of water - refill first.",
};

export function BulkActionsBar({
  crops,
  farmLevel,
  instantFinishAllRemainingToday,
  onChanged,
}: {
  crops: CropType[];
  farmLevel: number;
  instantFinishAllRemainingToday: number;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showCropPicker, setShowCropPicker] = useState(false);
  // A string, not a number - clamping on every keystroke makes the
  // field impossible to clear and retype. Blank means "every empty tile".
  const [plantQuantityInput, setPlantQuantityInput] = useState("");

  async function harvestAll() {
    setIsBusy(true);
    setNotice(null);
    const res = await apiFetch("/api/farm/tiles/harvest-all", { method: "POST" });
    const result = await res.json().catch(() => ({ ok: false }));
    setIsBusy(false);
    if (!result.ok) {
      setNotice(HARVEST_ERROR_LABELS[result.reason] ?? "Couldn't harvest - try again.");
      return;
    }
    onChanged();
    setNotice(`✓ Harvested ${result.harvestedCount} tile${result.harvestedCount === 1 ? "" : "s"}!`);
  }

  async function plantAll(cropId: string) {
    setIsBusy(true);
    setNotice(null);
    setShowCropPicker(false);
    const quantity = plantQuantityInput === "" ? undefined : Math.max(1, Number(plantQuantityInput) || 1);
    const res = await apiFetch("/api/farm/tiles/plant-all", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cropId, quantity }),
    });
    const result = await res.json().catch(() => ({ ok: false }));
    setIsBusy(false);
    setPlantQuantityInput("");
    if (!result.ok) {
      setNotice(PLANT_ERROR_LABELS[result.reason] ?? "Couldn't plant - try again.");
      return;
    }
    onChanged();
    setNotice(`✓ Planted ${result.plantedCount}, watered ${result.wateredCount}.`);
  }

  async function waterAll() {
    setIsBusy(true);
    setNotice(null);
    const res = await apiFetch("/api/farm/tiles/water-all", { method: "POST" });
    const result = await res.json().catch(() => ({ ok: false }));
    setIsBusy(false);
    if (!result.ok) {
      setNotice(WATER_ERROR_LABELS[result.reason] ?? "Couldn't water - try again.");
      return;
    }
    onChanged();
    setNotice(`✓ Watered ${result.wateredCount} tile${result.wateredCount === 1 ? "" : "s"}!`);
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <button disabled={isBusy} onClick={harvestAll} className={BULK_BUTTON}>
          🧺 Harvest
        </button>
        <button disabled={isBusy} onClick={() => setShowCropPicker((v) => !v)} className={BULK_BUTTON}>
          🌱 Plant
        </button>
        <button disabled={isBusy} onClick={waterAll} className={BULK_BUTTON}>
          💧 Water
        </button>
      </div>
      {showCropPicker && (
        <div className="space-y-1 rounded-lg bg-brand-green-soft p-2">
          <div className="flex items-center gap-2">
            <p className="flex-1 text-xs text-ink-soft">How many tiles? (blank = all empty)</p>
            <input
              type="number"
              min={1}
              value={plantQuantityInput}
              onChange={(e) => setPlantQuantityInput(e.target.value)}
              placeholder="All"
              className="w-16 rounded-lg bg-white/70 px-2 py-1 text-sm"
            />
          </div>
          {crops
            .filter((c) => c.levelRequired <= farmLevel && !c.isGamble)
            .map((c) => (
              <button
                key={c.id}
                disabled={isBusy}
                onClick={() => plantAll(c.id)}
                className="flex w-full items-center justify-between rounded-lg bg-white/60 px-3 py-2 text-sm disabled:opacity-40"
              >
                <span>
                  {c.emoji} {c.name}
                </span>
                <span className="tabular-nums text-ink-soft">{c.baseCostCoins} coins</span>
              </button>
            ))}
        </div>
      )}
      <WatchAdButton
        type="instant_finish"
        label={
          instantFinishAllRemainingToday > 0
            ? `Watch ad to instant finish crop grow (${instantFinishAllRemainingToday} left today)`
            : "No instant finishes left today"
        }
        payload={{ target: "all_tiles" }}
        disabled={instantFinishAllRemainingToday <= 0}
        onWatched={onChanged}
      />
      {notice ? <p className="text-center text-xs text-brand-green-dark">{notice}</p> : null}
    </div>
  );
}
