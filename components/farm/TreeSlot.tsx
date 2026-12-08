"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { BuyWithStarsButton } from "@/components/BuyWithStarsButton";
import { WatchAdButton } from "@/components/WatchAdButton";
import type { TreeType, OwnedTree } from "@/lib/farm/types";
import { FARM_STARS_BOOST_PRICES } from "@/lib/farm/constants";

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}min`;
  return `${Math.round(minutes / 60)}h`;
}

function msUntilReady(readyAt: string, now: number): number {
  return Math.max(0, new Date(readyAt).getTime() - now);
}

export function TreeSlot({
  slotIndex,
  owned,
  treeTypes,
  farmLevel,
  farmCoins,
  onChanged,
}: {
  slotIndex: number;
  owned: OwnedTree | undefined;
  treeTypes: TreeType[];
  farmLevel: number;
  farmCoins: number;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const isBusyRef = useRef(false);

  useEffect(() => {
    if (owned?.isReady) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [owned?.isReady]);

  async function collect(path: string) {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setIsBusy(true);
    setError(null);
    const res = await apiFetch(path, { method: "POST" });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    isBusyRef.current = false;
    setIsBusy(false);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    onChanged();
  }

  async function buy(treeTypeId: string) {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setIsBusy(true);
    setError(null);
    const res = await apiFetch("/api/farm/orchard/trees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slotIndex, treeTypeId }),
    });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    isBusyRef.current = false;
    setIsBusy(false);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    setShowPicker(false);
    onChanged();
  }

  if (!owned) {
    return (
      <Card className="space-y-2">
        {showPicker ? (
          <div className="space-y-2">
            {treeTypes
              .filter((t) => t.levelRequired <= farmLevel)
              .map((t) => (
                <button
                  key={t.id}
                  disabled={isBusy || farmCoins < t.baseCostCoins}
                  onClick={() => buy(t.id)}
                  className="flex w-full items-center justify-between rounded-lg bg-brand-green-soft px-3 py-2 text-sm disabled:opacity-40"
                >
                  <span>
                    {t.emoji} {t.name}
                  </span>
                  <span className="tabular-nums text-ink-soft">{t.baseCostCoins} coins</span>
                </button>
              ))}
            <button onClick={() => setShowPicker(false)} className="text-xs text-ink-soft">
              Cancel
            </button>
          </div>
        ) : (
          <button onClick={() => setShowPicker(true)} className="flex h-16 w-full items-center justify-center text-ink-soft">
            + Plant tree
          </button>
        )}
        {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
      </Card>
    );
  }

  const treeType = treeTypes.find((t) => t.id === owned.treeTypeId);
  const remainingMs = msUntilReady(owned.readyAt, now);
  const cycleMs = (treeType?.regrowSeconds ?? 0) * 1000;
  const progress = cycleMs > 0 ? Math.min(1, Math.max(0, 1 - remainingMs / cycleMs)) : 0;

  if (owned.removalStartedAt) {
    const removalMs = msUntilReady(owned.removalReadyAt ?? owned.removalStartedAt, now);
    return (
      <Card className="space-y-2 text-center">
        <div className="text-2xl opacity-40">🪵</div>
        <div className="text-sm font-semibold">{treeType?.name}</div>
        <p className="text-xs text-ink-soft">
          Being chopped down - slot frees up in {formatSeconds(Math.ceil(removalMs / 1000))}
        </p>
        <BuyWithStarsButton
          action="instant_finish"
          stars={FARM_STARS_BOOST_PRICES.instant_finish}
          label="Finish now"
          payload={{ target: "tree_chop", treeId: owned.id }}
          size="sm"
          onPurchased={onChanged}
        />
        <WatchAdButton
          type="instant_finish"
          label="Watch ad to finish now"
          payload={{ target: "tree_chop", treeId: owned.id }}
          onWatched={onChanged}
        />
        {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
      </Card>
    );
  }

  return (
    <Card className="space-y-2 text-center">
      <div className="text-2xl">{treeType?.emoji}</div>
      <div className="text-sm font-semibold">{treeType?.name}</div>

      {owned.isReady ? (
        <button
          disabled={isBusy}
          onClick={() => collect(`/api/farm/orchard/trees/${owned.id}/collect`)}
          className="w-full rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
        >
          Collect fruit (+{treeType?.xpReward} xp)
        </button>
      ) : (
        <div className="space-y-1">
          <p className="text-xs text-ink-soft">Next fruit in {formatSeconds(Math.ceil(remainingMs / 1000))}</p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
            <div className="h-full bg-brand-green transition-all" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      )}
      <ConfirmButton
        disabled={isBusy}
        onConfirm={() => collect(`/api/farm/orchard/trees/${owned.id}/chop`)}
        className="text-xs text-ink-soft underline disabled:opacity-40"
        confirmTitle={`Chop down ${treeType?.name}?`}
        confirmMessage={
          <p>This can&apos;t be undone once it finishes. The slot frees up in 1h - you&apos;ll need to plant a new tree to refill it.</p>
        }
        confirmLabel="Chop down"
      >
        Chop down tree (frees slot in 1h)
      </ConfirmButton>
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </Card>
  );
}
