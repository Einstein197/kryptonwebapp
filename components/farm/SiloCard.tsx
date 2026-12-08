"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { InfoButton } from "@/components/ui/InfoButton";
import type { SiloEntry, CropType } from "@/lib/farm/types";
import { qualitySellMultiplier } from "@/lib/farm/quality-roll";

// Mirrors contribute_to_export_order()'s actual payout formula exactly
// (round(quantity * base_sell_coins * 1.5), doubled with Battle Pass) -
// that formula ignores quality entirely, so this estimate must too.
const CONTRACT_SELL_MULTIPLIER = 1.5;

export function SiloCard({
  silo,
  crops,
  battlePassActive,
  onChanged,
}: {
  silo: SiloEntry[];
  crops: CropType[];
  battlePassActive: boolean;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [showContractValue, setShowContractValue] = useState(false);

  async function sell(entry: SiloEntry) {
    setIsBusy(true);
    await apiFetch("/api/farm/silo/sell", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cropId: entry.cropId, quality: entry.quality, quantity: entry.quantity }),
    });
    setIsBusy(false);
    onChanged();
  }

  const infoButton = (
    <InfoButton title="Silo">
      <p>Harvested crops land here, sorted by quality - normal, good, excellent, or golden.</p>
      <p>Higher quality sells for more coins. Sell all of a stack whenever you want the coins.</p>
      <p>
        The value shown can toggle between selling directly here, and delivering to the current Export
        Contract instead (which ignores quality and pays a flat 1.5x, doubled with Battle Pass).
      </p>
    </InfoButton>
  );

  function entryValue(entry: SiloEntry, crop: CropType | undefined): number {
    if (!crop) return 0;
    const multiplier = showContractValue
      ? CONTRACT_SELL_MULTIPLIER * (battlePassActive ? 2 : 1)
      : qualitySellMultiplier(entry.quality);
    return Math.round(crop.baseSellCoins * multiplier * entry.quantity);
  }

  const totalValue = silo.reduce((sum, entry) => sum + entryValue(entry, crops.find((c) => c.id === entry.cropId)), 0);

  if (silo.length === 0) {
    return (
      <Card>
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-bold">🧺 Silo</h2>
          {infoButton}
        </div>
        <p className="mt-1 text-xs text-ink-soft">Empty - harvest crops to fill it.</p>
      </Card>
    );
  }

  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-bold">🧺 Silo</h2>
          {infoButton}
        </div>
        <button
          onClick={() => setShowContractValue((v) => !v)}
          className="rounded-full bg-black/10 px-2 py-0.5 text-[10px] font-semibold text-ink-soft"
        >
          {showContractValue ? "Contract value" : "Direct sell"}
        </button>
      </div>
      {silo.map((entry) => {
        const crop = crops.find((c) => c.id === entry.cropId);
        return (
          <div key={`${entry.cropId}-${entry.quality}`} className="flex items-center justify-between text-sm">
            <span>
              {crop?.emoji} {crop?.name}{" "}
              <span className="text-xs text-ink-soft">
                ({entry.quality}) x{entry.quantity} · {entryValue(entry, crop)} coins
              </span>
            </span>
            <Button variant="ghost" disabled={isBusy} onClick={() => sell(entry)}>
              Sell all
            </Button>
          </div>
        );
      })}
      <div className="flex items-center justify-between border-t border-black/10 pt-2 text-xs font-semibold text-ink-soft">
        <span>Total ({showContractValue ? "contract" : "direct sell"})</span>
        <span className="tabular-nums">{totalValue} coins</span>
      </div>
    </Card>
  );
}
