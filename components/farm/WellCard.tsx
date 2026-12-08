"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { InfoButton } from "@/components/ui/InfoButton";
import { accrueWater, secondsUntilNextUnit, wellProductionPerHour } from "@/lib/farm/well";
import {
  FARM_MAX_WELL_LEVEL,
  FARM_MAX_WELL_STORAGE_LEVEL,
  FARM_WATER_CAPACITY_PER_STORAGE_LEVEL,
  FARM_WELL_UPGRADE_COST_PER_LEVEL,
} from "@/lib/farm/constants";

function formatCountdown(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function WellCard({
  level,
  storageLevel,
  lastCollectedAt,
  amount,
  capacity,
  farmCoins,
  onChanged,
}: {
  level: number;
  storageLevel: number;
  lastCollectedAt: string;
  amount: number;
  capacity: number;
  farmCoins: number;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  async function run(path: string) {
    setIsBusy(true);
    setError(null);
    const res = await apiFetch(path, { method: "POST" });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setIsBusy(false);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    onChanged();
  }

  const { amount: projectedAmount } = accrueWater({ level, lastCollectedAt, capacity, currentAmount: amount, now });
  const pending = Math.max(0, projectedAmount - amount);
  const fillPercent = capacity > 0 ? Math.min(100, Math.round((projectedAmount / capacity) * 100)) : 0;
  const isTankFull = amount >= capacity;
  // Once accrual would already cap out the tank, waiting longer produces
  // nothing extra - no point counting down to a wasted unit.
  const showCountdown = projectedAmount < capacity;
  const countdown = showCountdown ? formatCountdown(secondsUntilNextUnit(level, lastCollectedAt, now)) : null;

  const isMaxLevel = level >= FARM_MAX_WELL_LEVEL;
  const upgradeCost = level * FARM_WELL_UPGRADE_COST_PER_LEVEL;

  const isMaxStorageLevel = storageLevel >= FARM_MAX_WELL_STORAGE_LEVEL;
  const storageUpgradeCost = storageLevel * FARM_WELL_UPGRADE_COST_PER_LEVEL;

  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-sm">
          <div className="flex items-center gap-1.5 font-semibold">
            ⛲ Well (Lv.{level})
            <InfoButton title="Well">
              <p>The well slowly fills with water on its own - tap Collect to move what&apos;s ready into your water tank.</p>
              <p>Upgrading the well increases how much water it produces per hour. Upgrading storage increases the tank&apos;s capacity, so less production is wasted while you&apos;re away.</p>
            </InfoButton>
          </div>
          <div className="text-xs text-ink-soft">
            {isTankFull
              ? "Tank full - collect to avoid wasting it"
              : pending > 0
                ? `+${pending} water ready`
                : "Producing water..."}
            {countdown ? ` - next in ${countdown}` : null}
          </div>
        </div>
        <Button variant="ghost" disabled={pending <= 0 || isBusy} onClick={() => run("/api/farm/well/collect")}>
          Collect
        </Button>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
        <div className="h-full bg-accent-cyan transition-all" style={{ width: `${fillPercent}%` }} />
      </div>
      {!isMaxLevel && (
        <button
          onClick={() => run("/api/farm/well/upgrade")}
          disabled={farmCoins < upgradeCost || isBusy}
          className="flex w-full items-center justify-between rounded-lg bg-brand-green-soft px-3 py-2 text-xs disabled:opacity-40"
        >
          <span>
            Upgrade to Lv.{level + 1} ({wellProductionPerHour(level)}/h → {wellProductionPerHour(level + 1)}/h)
          </span>
          <span className="tabular-nums font-semibold">{upgradeCost} coins</span>
        </button>
      )}
      {!isMaxStorageLevel && (
        <button
          onClick={() => run("/api/farm/well/storage/upgrade")}
          disabled={farmCoins < storageUpgradeCost || isBusy}
          className="flex w-full items-center justify-between rounded-lg bg-brand-green-soft px-3 py-2 text-xs disabled:opacity-40"
        >
          <span>
            Storage to Lv.{storageLevel + 1} ({capacity} → {capacity + FARM_WATER_CAPACITY_PER_STORAGE_LEVEL} water)
          </span>
          <span className="tabular-nums font-semibold">{storageUpgradeCost} coins</span>
        </button>
      )}
      {error ? <p className="text-xs font-semibold text-tile-pink">{error.replace(/_/g, " ")}</p> : null}
    </Card>
  );
}
