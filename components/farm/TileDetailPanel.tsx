"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { BuyWithStarsButton } from "@/components/BuyWithStarsButton";
import { WatchAdButton } from "@/components/WatchAdButton";
import type { FarmTileView, CropType } from "@/lib/farm/types";
import { getTileStatus } from "@/lib/farm/tile-status";
import { FARM_STARS_BOOST_PRICES } from "@/lib/farm/constants";

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return `${minutes}min`;
}

export function TileDetailPanel({
  tile,
  crops,
  farmLevel,
  farmCoins,
  farmWaterAmount,
  onChanged,
  onClose,
}: {
  tile: FarmTileView;
  crops: CropType[];
  farmLevel: number;
  farmCoins: number;
  farmWaterAmount: number;
  onChanged: () => void;
  onClose: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const crop = crops.find((c) => c.id === tile.cropId);

  // Same reasoning as TileCell: don't trust the server snapshot's
  // `status` while this panel sits open and the crop finishes growing.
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

  async function runAction(
    path: string,
    body?: Record<string, unknown>,
    closeOnSuccess = false,
    onSuccess?: (result: Record<string, unknown>) => void
  ) {
    setIsBusy(true);
    setError(null);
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
    onSuccess?.(result);
    onChanged();
    // Watering a tile leaves nothing left to do until it's ready - close
    // instead of showing a dead-end "is growing" panel with no action.
    if (closeOnSuccess) onClose();
  }

  // Gamble crops skip the Silo entirely - the only way a player ever
  // learns what a harvest did is this notice (normal harvests stay
  // silent, same as before).
  function harvest() {
    runAction(`/api/farm/tiles/${tile.tileIndex}/harvest`, undefined, false, (result) => {
      if (!crop?.isGamble) return;
      if (result.quality === "withered") {
        setNotice("💀 Withered - crop lost.");
      } else if (result.quality === "jackpot") {
        setNotice(`🎰 Jackpot! +${(result.coins as number) - farmCoins} coins`);
      }
      setTimeout(() => setNotice(null), 3000);
    });
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      style={{
        position: "fixed",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 2147483647,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.75)",
      }}
      onClick={onClose}
    >
      <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <Card className="max-h-[75vh] space-y-3 overflow-y-auto rounded-b-none">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Tile #{tile.tileIndex + 1}</h2>
            <button onClick={onClose} className="text-xs text-ink-soft">
              Close
            </button>
          </div>

      {status === "empty" && (
        <div className="space-y-2">
          <p className="text-xs text-ink-soft">Choose a crop to plant:</p>
          {crops
            .filter((c) => c.levelRequired <= farmLevel)
            .map((c) => (
              <button
                key={c.id}
                disabled={isBusy || farmCoins < c.baseCostCoins}
                onClick={() => runAction(`/api/farm/tiles/${tile.tileIndex}/plant`, { cropId: c.id })}
                className="flex w-full items-center justify-between rounded-lg bg-brand-green-soft px-3 py-2 text-sm disabled:opacity-40"
              >
                <span>
                  {c.isGamble ? "⚠️ " : ""}
                  {c.emoji} {c.name}
                </span>
                <span className="tabular-nums text-ink-soft">
                  {c.baseCostCoins} coins · {formatSeconds(c.growSeconds)}
                </span>
              </button>
            ))}
        </div>
      )}

      {status === "growing" && (
        <div className="space-y-2">
          <p className="text-sm">
            {crop?.emoji} {crop?.name} is growing.
          </p>
          {!tile.wateredAt && (
            <Button
              variant="ghost"
              disabled={isBusy || farmWaterAmount < 1}
              onClick={() => runAction(`/api/farm/tiles/${tile.tileIndex}/water`, undefined, true)}
              className="w-full"
            >
              {farmWaterAmount < 1 ? "Out of water - refill first" : "Water (uses 1 water)"}
            </Button>
          )}
          <BuyWithStarsButton
            action="instant_finish"
            stars={FARM_STARS_BOOST_PRICES.instant_finish}
            label="Finish now"
            payload={{ target: "tile", tileIndex: tile.tileIndex }}
            onPurchased={onChanged}
          />
          <WatchAdButton
            type="instant_finish"
            label="Watch ad to finish now"
            payload={{ target: "tile", tileIndex: tile.tileIndex }}
            onWatched={onChanged}
          />
          <button
            disabled={isBusy}
            onClick={() => runAction(`/api/farm/tiles/${tile.tileIndex}/cancel`, undefined, true)}
            className="w-full text-xs text-ink-soft underline disabled:opacity-40"
          >
            Cancel (refund {Math.floor((crop?.baseCostCoins ?? 0) / 2)} coins, lose the crop)
          </button>
        </div>
      )}

      {status === "ready" && (
        <div className="space-y-2">
          <p className="text-sm">
            {crop?.emoji} {crop?.name} is ready to harvest!
          </p>
          <Button disabled={isBusy} onClick={harvest} className="w-full">
            Harvest
          </Button>
        </div>
      )}

      {status === "raided" && (
        <div className="space-y-2">
          <p className="text-sm text-ink-soft">
            🔥 This tile was raided in a PVP attack - locked until{" "}
            {tile.pvpLockedUntil ? new Date(tile.pvpLockedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "soon"}.
          </p>
        </div>
      )}

      {status === "dead" && (
        <div className="space-y-2">
          <p className="text-sm text-ink-soft">This crop wilted - it was never watered in time.</p>
          <BuyWithStarsButton
            action="revive_tile"
            stars={FARM_STARS_BOOST_PRICES.revive_tile}
            label="Revive"
            payload={{ tileIndex: tile.tileIndex }}
            onPurchased={onChanged}
          />
          <WatchAdButton
            type="revive_tile"
            label="Watch ad to revive"
            payload={{ tileIndex: tile.tileIndex }}
            onWatched={onChanged}
          />
          <Button
            variant="ghost"
            disabled={isBusy}
            onClick={() => runAction(`/api/farm/tiles/${tile.tileIndex}/clear`)}
            className="w-full"
          >
            Clear tile (free, loses crop)
          </Button>
        </div>
      )}

          {notice ? <p className="text-xs font-semibold text-brand-green-dark">{notice}</p> : null}
          {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
        </Card>
      </div>
    </div>,
    document.body
  );
}
