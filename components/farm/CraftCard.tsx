"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { InfoButton } from "@/components/ui/InfoButton";
import { BuyWithStarsButton } from "@/components/BuyWithStarsButton";
import { WatchAdButton } from "@/components/WatchAdButton";
import type { AnimalType, ProductCraftEntry } from "@/lib/farm/types";
import {
  FARM_PRODUCT_CRAFT_INPUT_QUANTITY,
  FARM_PRODUCT_CRAFT_PAYOUT_MULTIPLIER,
  FARM_STARS_BOOST_PRICES,
} from "@/lib/farm/constants";

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}min`;
  return `${Math.round(minutes / 60)}h`;
}

export function CraftCard({
  animalType,
  ownedQuantity,
  craftedQuantity,
  craft,
  onChanged,
}: {
  animalType: AnimalType;
  ownedQuantity: number;
  craftedQuantity: number;
  craft: ProductCraftEntry | undefined;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const readyAtMs = craft ? new Date(craft.readyAt).getTime() : 0;
  const isCrafting = !!craft && readyAtMs > now;
  const isReady = !!craft && !isCrafting;

  useEffect(() => {
    if (!isCrafting) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isCrafting]);

  async function run(path: string, body?: Record<string, unknown>) {
    setIsBusy(true);
    setError(null);
    setNotice(null);
    const res = await apiFetch(path, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setIsBusy(false);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    if (typeof result.xp === "number") {
      setNotice(`+${animalType.xpReward * FARM_PRODUCT_CRAFT_INPUT_QUANTITY} xp`);
      setTimeout(() => setNotice(null), 2500);
    }
    onChanged();
  }

  const sellValuePerUnit =
    animalType.productSellCoins * FARM_PRODUCT_CRAFT_INPUT_QUANTITY * FARM_PRODUCT_CRAFT_PAYOUT_MULTIPLIER;
  const instantSellValue = animalType.productSellCoins * FARM_PRODUCT_CRAFT_INPUT_QUANTITY;
  const canStart = ownedQuantity >= FARM_PRODUCT_CRAFT_INPUT_QUANTITY;

  const startedAtMs = craft ? new Date(craft.startedAt).getTime() : 0;
  const progress =
    isCrafting && readyAtMs > startedAtMs ? Math.min(1, Math.max(0, (now - startedAtMs) / (readyAtMs - startedAtMs))) : 0;
  const remainingMs = isCrafting ? Math.max(0, readyAtMs - now) : 0;

  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          {animalType.emoji} {animalType.productName}
          <InfoButton title={`Craft: ${animalType.craftedProductName}`}>
            <p>
              Uses {FARM_PRODUCT_CRAFT_INPUT_QUANTITY} stored {animalType.productName} and takes{" "}
              {formatSeconds(animalType.cooldownSeconds)} to make 1 {animalType.craftedProductEmoji}{" "}
              {animalType.craftedProductName}.
            </p>
            <p>
              Selling the crafted item pays {sellValuePerUnit} coins - more than the {instantSellValue} coins you&apos;d
              get selling the raw {animalType.productName} instantly. Collecting it also grants xp.
            </p>
          </InfoButton>
        </div>
        <div className="text-xs text-ink-soft">have {ownedQuantity}</div>
      </div>

      {isCrafting ? (
        <div className="space-y-1">
          <p className="text-xs text-ink-soft">Crafting... ready in {formatSeconds(Math.ceil(remainingMs / 1000))}</p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
            <div className="h-full bg-brand-green transition-all" style={{ width: `${progress * 100}%` }} />
          </div>
          <BuyWithStarsButton
            action="instant_finish"
            stars={FARM_STARS_BOOST_PRICES.instant_finish}
            label="Finish now"
            payload={{ target: "craft", animalTypeId: animalType.id }}
            size="sm"
            onPurchased={onChanged}
          />
          <WatchAdButton
            type="instant_finish"
            label="Watch ad to finish now"
            payload={{ target: "craft", animalTypeId: animalType.id }}
            onWatched={onChanged}
          />
        </div>
      ) : isReady ? (
        <button
          disabled={isBusy}
          onClick={() => run(`/api/farm/craft/${animalType.id}/collect`)}
          className="w-full rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
        >
          Collect {animalType.craftedProductEmoji} {animalType.craftedProductName}
        </button>
      ) : (
        <div className="space-y-1">
          <p className="text-xs text-ink-soft">
            Uses {FARM_PRODUCT_CRAFT_INPUT_QUANTITY} {animalType.productName} · {formatSeconds(animalType.cooldownSeconds)}{" "}
            · makes 1 {animalType.craftedProductEmoji} {animalType.craftedProductName} (sells for {sellValuePerUnit}{" "}
            vs {instantSellValue} selling the raw product instantly)
          </p>
          <button
            disabled={isBusy || !canStart}
            onClick={() => run(`/api/farm/craft/${animalType.id}/start`)}
            className="w-full rounded-lg bg-brand-green-soft px-3 py-1.5 text-xs font-semibold text-brand-green-dark disabled:opacity-40"
          >
            {canStart ? "Start craft" : `Need ${FARM_PRODUCT_CRAFT_INPUT_QUANTITY} ${animalType.productName}`}
          </button>
        </div>
      )}

      {craftedQuantity > 0 ? (
        <div className="flex items-center justify-between rounded-lg bg-brand-gold-light px-3 py-1.5">
          <span className="text-xs font-semibold">
            {animalType.craftedProductEmoji} {animalType.craftedProductName} x{craftedQuantity}
          </span>
          <button
            disabled={isBusy}
            onClick={() => run(`/api/farm/craft/${animalType.id}/sell`, { quantity: craftedQuantity })}
            className="rounded-lg bg-brand-green px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
          >
            Sell all (+{sellValuePerUnit * craftedQuantity})
          </button>
        </div>
      ) : null}

      {notice ? <p className="text-xs font-semibold text-brand-green-dark">{notice}</p> : null}
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </Card>
  );
}
