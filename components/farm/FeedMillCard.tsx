"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { InfoButton } from "@/components/ui/InfoButton";
import type { FeedType, FeedStockEntry, AnimalProductEntry, SiloEntry, CropType } from "@/lib/farm/types";

export function FeedMillCard({
  feedTypes,
  feedStock,
  animalProducts,
  silo,
  crops,
  farmCoins,
  onChanged,
}: {
  feedTypes: FeedType[];
  feedStock: FeedStockEntry[];
  animalProducts: AnimalProductEntry[];
  silo: SiloEntry[];
  crops: CropType[];
  farmCoins: number;
  onChanged: () => void;
}) {
  const totalAnimalProducts = animalProducts.reduce((sum, entry) => sum + entry.quantity, 0);
  const siloQuantityByCrop = (cropId: string) =>
    silo.filter((s) => s.cropId === cropId).reduce((sum, entry) => sum + entry.quantity, 0);
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function craft(feedTypeId: string) {
    setIsBusy(true);
    setError(null);
    const res = await apiFetch("/api/farm/feedmill/craft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedTypeId, quantity: 1 }),
    });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setIsBusy(false);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    onChanged();
  }

  return (
    <Card className="space-y-2">
      <div className="flex items-center gap-1.5">
        <h2 className="text-sm font-bold">🏭 Feed Mill</h2>
        <InfoButton title="Feed Mill">
          <p>Spend coins (and some feeds also need crops from your Silo) to craft feed - each animal eats a specific feed type to start producing.</p>
          <p>Premium Feed is different: instead of coins, it bundles 3 stored animal products into 1 unit that halves an animal&apos;s wait time when used.</p>
        </InfoButton>
      </div>
      {feedTypes.map((feed) => {
        const stock = feedStock.find((s) => s.feedTypeId === feed.id)?.quantity ?? 0;
        const recipeCrop = feed.recipeCropId ? crops.find((c) => c.id === feed.recipeCropId) : null;
        const ownedCrop = feed.recipeCropId ? siloQuantityByCrop(feed.recipeCropId) : 0;
        const canAfford =
          farmCoins >= feed.craftCostCoins &&
          totalAnimalProducts >= feed.animalProductsRequired &&
          ownedCrop >= feed.recipeCropQuantity;
        return (
          <div key={feed.id} className="flex items-center justify-between gap-2 text-sm">
            <span>
              {feed.emoji} {feed.name} <span className="tabular-nums text-ink-soft">({stock} in stock)</span>
              {feed.animalProductsRequired > 0 ? (
                <div className="text-xs text-ink-soft">
                  Bundles {feed.animalProductsRequired} animal products into 1 (have {totalAnimalProducts})
                </div>
              ) : null}
              {recipeCrop ? (
                <div className="text-xs text-ink-soft">
                  Needs {feed.recipeCropQuantity} {recipeCrop.emoji} {recipeCrop.name} (have {ownedCrop})
                </div>
              ) : null}
            </span>
            <Button variant="ghost" disabled={isBusy || !canAfford} onClick={() => craft(feed.id)}>
              Craft +{feed.outputAmount} ({feed.craftCostCoins} coins)
            </Button>
          </div>
        );
      })}
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </Card>
  );
}
