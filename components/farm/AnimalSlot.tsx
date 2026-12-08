"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { BuyWithStarsButton } from "@/components/BuyWithStarsButton";
import { WatchAdButton } from "@/components/WatchAdButton";
import type { AnimalType, OwnedAnimal } from "@/lib/farm/types";
import { FARM_STARS_BOOST_PRICES } from "@/lib/farm/constants";

const ACTION_BUTTON = "w-full rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40";

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}min`;
  return `${Math.round(minutes / 60)}h`;
}

function msUntilReady(readyAt: string | null, now: number): number {
  if (!readyAt) return 0;
  return Math.max(0, new Date(readyAt).getTime() - now);
}

export function AnimalSlot({
  slotIndex,
  owned,
  animalTypes,
  farmLevel,
  farmCoins,
  storedProductQuantity,
  premiumFeedStock,
  onChanged,
}: {
  slotIndex: number;
  owned: OwnedAnimal | undefined;
  animalTypes: AnimalType[];
  farmLevel: number;
  farmCoins: number;
  storedProductQuantity: number;
  premiumFeedStock: number;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // setIsBusy's re-render doesn't land before a second fast tap/double
  // click is handled, so `disabled={isBusy}` alone lets both go through
  // (e.g. "Keep" firing twice and storing 2 products from one tap).
  // A ref is set synchronously, before any render, so it closes that gap.
  const isBusyRef = useRef(false);

  const isFeeding = !!owned?.fedAt && !owned.isReady;

  useEffect(() => {
    if (!isFeeding) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isFeeding]);

  async function run(path: string, body?: Record<string, unknown>, successNotice?: string) {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setIsBusy(true);
    setError(null);
    setNotice(null);
    const res = await apiFetch(path, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    isBusyRef.current = false;
    setIsBusy(false);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    setShowPicker(false);
    if (successNotice) {
      setNotice(successNotice);
      setTimeout(() => setNotice(null), 2500);
    }
    onChanged();
  }

  if (!owned) {
    return (
      <Card className="space-y-2">
        {showPicker ? (
          <div className="space-y-2">
            {animalTypes
              .filter((a) => a.levelRequired <= farmLevel)
              .map((a) => (
                <button
                  key={a.id}
                  disabled={isBusy || farmCoins < a.baseCostCoins}
                  onClick={() => run("/api/farm/barn/animals", { slotIndex, animalTypeId: a.id })}
                  className="flex w-full items-center justify-between rounded-lg bg-brand-green-soft px-3 py-2 text-sm disabled:opacity-40"
                >
                  <span>
                    {a.emoji} {a.name}
                  </span>
                  <span className="tabular-nums text-ink-soft">{a.baseCostCoins} coins</span>
                </button>
              ))}
            <button onClick={() => setShowPicker(false)} className="text-xs text-ink-soft">
              Cancel
            </button>
          </div>
        ) : (
          <button onClick={() => setShowPicker(true)} className="flex h-16 w-full items-center justify-center text-ink-soft">
            + Buy animal
          </button>
        )}
        {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
      </Card>
    );
  }

  const animalType = animalTypes.find((a) => a.id === owned.animalTypeId);
  const remainingMs = msUntilReady(owned.readyAt, now);
  const cooldownMs = (animalType?.cooldownSeconds ?? 0) * 1000;
  const progress = cooldownMs > 0 ? Math.min(1, Math.max(0, 1 - remainingMs / cooldownMs)) : 0;

  return (
    <Card className="space-y-2 text-center">
      <div className="text-2xl">{animalType?.emoji}</div>
      <div className="text-sm font-semibold">{animalType?.name}</div>

      {owned.isReady ? (
        <div className="space-y-4">
          <p className="text-xs text-ink-soft">
            {animalType?.productName} ready{storedProductQuantity > 0 ? ` - ${storedProductQuantity} stored` : ""}
          </p>
          <button
            disabled={isBusy}
            onClick={() =>
              run(
                `/api/farm/barn/animals/${owned.id}/collect`,
                { keep: false },
                `+${animalType?.productSellCoins} coins! +${animalType?.xpReward} xp`
              )
            }
            className={`${ACTION_BUTTON} bg-brand-green text-white`}
          >
            Sell (+{animalType?.productSellCoins} coins)
          </button>
          <button
            disabled={isBusy}
            onClick={() =>
              run(
                `/api/farm/barn/animals/${owned.id}/collect`,
                { keep: true },
                `${animalType?.productName} stored. +${animalType?.xpReward} xp`
              )
            }
            className={`${ACTION_BUTTON} bg-brand-green-soft text-brand-green-dark`}
          >
            Keep {animalType?.productName} (for Premium Feed)
          </button>
        </div>
      ) : owned.fedAt ? (
        <div className="space-y-1">
          <p className="text-xs text-ink-soft">Ready in {formatSeconds(Math.ceil(remainingMs / 1000))}</p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
            <div className="h-full bg-brand-green transition-all" style={{ width: `${progress * 100}%` }} />
          </div>
          <BuyWithStarsButton
            action="instant_finish"
            stars={FARM_STARS_BOOST_PRICES.instant_finish}
            label="Finish now"
            payload={{ target: "animal", animalId: owned.id }}
            size="sm"
            onPurchased={onChanged}
          />
          <WatchAdButton
            type="instant_finish"
            label="Watch ad to finish now"
            payload={{ target: "animal", animalId: owned.id }}
            onWatched={onChanged}
          />
        </div>
      ) : (
        <div className="space-y-1">
          <button
            disabled={isBusy}
            onClick={() => run(`/api/farm/barn/animals/${owned.id}/feed`, { usePremium: false })}
            className={`${ACTION_BUTTON} bg-brand-green-soft text-brand-green-dark`}
          >
            Feed ({animalType?.feedAmountPerCycle} {animalType?.feedTypeId})
          </button>
          {premiumFeedStock > 0 ? (
            <button
              disabled={isBusy}
              onClick={() => run(`/api/farm/barn/animals/${owned.id}/feed`, { usePremium: true })}
              className={`${ACTION_BUTTON} bg-brand-green-soft text-brand-green-dark`}
            >
              🧺 Feed with Premium (half wait)
            </button>
          ) : null}
        </div>
      )}
      {!owned.isReady ? (
        <ConfirmButton
          disabled={isBusy}
          onConfirm={() => run(`/api/farm/barn/animals/${owned.id}/sell`, undefined, `Animal sold`)}
          className="text-xs text-ink-soft underline disabled:opacity-40"
          confirmTitle={`Sell ${animalType?.name}?`}
          confirmMessage={<p>This removes the animal from its slot for good - you&apos;ll need to buy a new one to refill it.</p>}
          confirmLabel="Sell"
        >
          Sell animal (+{Math.floor((animalType?.baseCostCoins ?? 0) / 2)} coins)
        </ConfirmButton>
      ) : null}
      {notice ? <p className="text-xs font-semibold text-brand-green-dark">{notice}</p> : null}
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </Card>
  );
}
