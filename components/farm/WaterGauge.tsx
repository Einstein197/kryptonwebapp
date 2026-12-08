"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { BuyWithStarsButton } from "@/components/BuyWithStarsButton";
import { WatchAdButton } from "@/components/WatchAdButton";
import { InfoButton } from "@/components/ui/InfoButton";
import { FARM_STARS_BOOST_PRICES, FARM_WATCH_AD_WATER_AMOUNT } from "@/lib/farm/constants";

const BUY_WATER_QUANTITY = 20;
const BUY_WATER_PRICE_PER_UNIT = 8;

export function WaterGauge({
  amount,
  capacity,
  farmCoins,
  onChanged,
}: {
  amount: number;
  capacity: number;
  farmCoins: number;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const percent = capacity > 0 ? Math.round((amount / capacity) * 100) : 0;
  const isLow = amount <= capacity * 0.2;
  const buyCost = BUY_WATER_QUANTITY * BUY_WATER_PRICE_PER_UNIT;
  const isFull = amount >= capacity;

  async function buyWater() {
    setIsBusy(true);
    setError(null);
    const res = await apiFetch("/api/farm/well/buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: BUY_WATER_QUANTITY }),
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
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-1.5 font-semibold">
          💧 Water
          <InfoButton title="Water">
            <p>Watering a tile keeps its crop alive - an unwatered tile dies before it finishes growing.</p>
            <p>
              Water comes from the Well, which refills over time, from a Stars refill when you&apos;re running low,
              or by buying it directly with coins.
            </p>
          </InfoButton>
        </span>
        <span className="tabular-nums text-ink-soft">
          {amount}/{capacity}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-brand-green-soft">
        <div className="h-full bg-accent-cyan" style={{ width: `${percent}%` }} />
      </div>
      {isLow ? (
        <BuyWithStarsButton
          action="refill_water"
          stars={FARM_STARS_BOOST_PRICES.refill_water}
          label="Refill"
          onPurchased={onChanged}
        />
      ) : null}
      <button
        disabled={isBusy || isFull || farmCoins < buyCost}
        onClick={buyWater}
        className="w-full rounded-lg bg-brand-green-soft px-3 py-1.5 text-xs font-semibold text-brand-green-dark disabled:opacity-40"
      >
        Buy {BUY_WATER_QUANTITY} water ({buyCost} coins)
      </button>
      <WatchAdButton
        type="refill_water"
        label={`Watch ad to get ${FARM_WATCH_AD_WATER_AMOUNT} water`}
        disabled={isFull}
        onWatched={onChanged}
      />
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </Card>
  );
}
