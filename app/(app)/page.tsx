"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useFarm } from "@/components/useFarm";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { BulkActionsBar } from "@/components/farm/BulkActionsBar";
import { TileCell } from "@/components/farm/TileCell";
import { TileDetailPanel } from "@/components/farm/TileDetailPanel";
import { WaterGauge } from "@/components/farm/WaterGauge";
import { SiloCard } from "@/components/farm/SiloCard";
import { WellCard } from "@/components/farm/WellCard";
import { FarmerWalker } from "@/components/farm/FarmerWalker";
import { TutorialModal } from "@/components/farm/TutorialModal";
import { EarnCoinsModal } from "@/components/farm/EarnCoinsModal";
import { WatchAdButton } from "@/components/WatchAdButton";
import { InfoButton } from "@/components/ui/InfoButton";
import { FARM_MAX_GRID_SIZE, FARM_EARN_COINS_AD_AMOUNT, STARS_BOOSTS_VISIBLE } from "@/lib/farm/constants";
import { xpProgress } from "@/lib/farm/xp";

export default function FarmPage() {
  const { apiFetch } = useAuth();
  const { data, isLoading, reload } = useFarm();
  const [selectedTileIndex, setSelectedTileIndex] = useState<number | null>(null);
  const [showEarnModal, setShowEarnModal] = useState(false);
  // Derived, not mirrored in an effect: dismissedLocally only ever flips
  // true (once, on close) and data.farm.hasSeenTutorial catches up to
  // true once a later reload picks up the server write.
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const showTutorial = !!data && !data.farm.hasSeenTutorial && !dismissedLocally;

  function dismissTutorial() {
    setDismissedLocally(true);
    void apiFetch("/api/farm/tutorial/seen", { method: "POST" });
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const { farm, tiles, silo, catalog, battlePassActive } = data;
  const selectedTile = tiles.find((tile) => tile.tileIndex === selectedTileIndex) ?? null;
  const xp = xpProgress(farm.level, farm.xp);

  async function expandGrid() {
    await apiFetch("/api/farm/grid/expand", { method: "POST" });
    await reload();
  }

  return (
    <div className="space-y-4 p-5">
      <div className="grid grid-cols-2 gap-3">
        <Card className="bg-brand-gold text-brand-maroon">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide opacity-80">
            Coins
            <InfoButton title="Coins & Level">
              <p>Coins buy seeds, animals, feed, grid expansions, and well/storage upgrades. Earn them by selling crops, animal products, or crafted goods, or buy some with Telegram Stars.</p>
              <p>Your level comes from xp, earned by harvesting crops, collecting from animals, and collecting crafted goods. Higher levels unlock better crops and animals.</p>
            </InfoButton>
          </div>
          <div className="tabular-nums mt-1 text-2xl font-bold">{farm.coins}</div>
          <div className="mt-0.5 flex items-center justify-between">
            <span className="text-xs opacity-80">Level {farm.level}</span>
            {STARS_BOOSTS_VISIBLE ? (
              <button
                onClick={() => setShowEarnModal(true)}
                className="rounded-full bg-black/10 px-2 py-0.5 text-[10px] font-semibold"
              >
                Get more
              </button>
            ) : null}
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/10">
            <div
              className="h-full bg-brand-maroon transition-all"
              style={{ width: `${Math.min(100, (xp.current / xp.required) * 100)}%` }}
            />
          </div>
          <div className="tabular-nums mt-0.5 text-[10px] opacity-80">
            {xp.current}/{xp.required} xp to Lv.{farm.level + 1}
          </div>
          <div className="mt-2">
            <WatchAdButton
              type="earn_coins"
              label={
                data.earnCoins.remainingToday > 0
                  ? `Watch ad to get ${FARM_EARN_COINS_AD_AMOUNT} coins (${data.earnCoins.remainingToday} left today)`
                  : "No free ad-coins left today"
              }
              disabled={data.earnCoins.remainingToday <= 0}
              onWatched={() => void reload()}
            />
          </div>
        </Card>
        <WaterGauge amount={farm.waterAmount} capacity={farm.waterCapacity} farmCoins={farm.coins} onChanged={reload} />
      </div>

      <WellCard
        level={farm.wellLevel}
        storageLevel={farm.wellStorageLevel}
        lastCollectedAt={farm.wellLastCollectedAt}
        amount={farm.waterAmount}
        capacity={farm.waterCapacity}
        farmCoins={farm.coins}
        onChanged={() => void reload()}
      />

      {farm.gridSize > 3 ? (
        <BulkActionsBar
          crops={catalog.crops}
          farmLevel={farm.level}
          instantFinishAllRemainingToday={data.instantFinishAllAds.remainingToday}
          onChanged={reload}
        />
      ) : null}

      <div className="relative">
        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${farm.gridSize}, minmax(0, 1fr))` }}
        >
          {tiles.map((tile) => (
            <TileCell
              key={tile.tileIndex}
              tile={tile}
              crop={catalog.crops.find((c) => c.id === tile.cropId)}
              selected={tile.tileIndex === selectedTileIndex}
              onSelect={() => setSelectedTileIndex(tile.tileIndex === selectedTileIndex ? null : tile.tileIndex)}
            />
          ))}
        </div>
        <FarmerWalker
          gridSize={farm.gridSize}
          avatarEmoji={farm.avatarEmoji}
          filledTileIndexes={tiles.filter((tile) => tile.status !== "empty").map((tile) => tile.tileIndex)}
        />
      </div>

      <SiloCard silo={silo} crops={catalog.crops} battlePassActive={battlePassActive} onChanged={reload} />

      {farm.gridSize < FARM_MAX_GRID_SIZE ? (
        <Button variant="ghost" onClick={expandGrid} className="w-full">
          Expand grid ({farm.gridSize * 1000} coins)
        </Button>
      ) : null}

      {selectedTile ? (
        <TileDetailPanel
          tile={selectedTile}
          crops={catalog.crops}
          farmLevel={farm.level}
          farmCoins={farm.coins}
          farmWaterAmount={farm.waterAmount}
          onChanged={() => {
            void reload();
          }}
          onClose={() => setSelectedTileIndex(null)}
        />
      ) : null}

      {showTutorial ? <TutorialModal onClose={dismissTutorial} /> : null}

      {STARS_BOOSTS_VISIBLE && showEarnModal ? (
        <EarnCoinsModal onPurchased={() => void reload()} onClose={() => setShowEarnModal(false)} />
      ) : null}
    </div>
  );
}
