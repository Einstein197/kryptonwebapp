"use client";

import { useFarm } from "@/components/useFarm";
import { Skeleton } from "@/components/ui/Skeleton";
import { AnimalSlot } from "@/components/farm/AnimalSlot";
import { FeedMillCard } from "@/components/farm/FeedMillCard";
import { AnimalProductsCard } from "@/components/farm/AnimalProductsCard";
import { TreeSlot } from "@/components/farm/TreeSlot";
import { FruitStockCard } from "@/components/farm/FruitStockCard";
import { FARM_ANIMAL_SLOTS, FARM_ORCHARD_SLOTS } from "@/lib/farm/constants";

export default function BarnPage() {
  const { data, isLoading, reload } = useFarm();

  if (isLoading || !data) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const { farm, animals, feedStock, animalProducts, silo, catalog, orchardTrees, fruitStock } = data;
  const premiumFeedStock = feedStock.find((f) => f.feedTypeId === "premium")?.quantity ?? 0;
  const lowestTreeLevel = Math.min(...catalog.treeTypes.map((t) => t.levelRequired));
  const showOrchard = farm.level >= lowestTreeLevel;

  return (
    <div className="space-y-4 p-5">
      <h1 className="text-lg font-bold">Barn</h1>

      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: FARM_ANIMAL_SLOTS }, (_, slotIndex) => {
          const owned = animals.find((a) => a.slotIndex === slotIndex);
          const storedProductQuantity = owned
            ? (animalProducts.find((p) => p.animalTypeId === owned.animalTypeId)?.quantity ?? 0)
            : 0;
          return (
            <AnimalSlot
              key={slotIndex}
              slotIndex={slotIndex}
              owned={owned}
              animalTypes={catalog.animalTypes}
              farmLevel={farm.level}
              farmCoins={farm.coins}
              storedProductQuantity={storedProductQuantity}
              premiumFeedStock={premiumFeedStock}
              onChanged={() => {
                void reload();
              }}
            />
          );
        })}
      </div>

      <FeedMillCard
        feedTypes={catalog.feedTypes}
        feedStock={feedStock}
        animalProducts={animalProducts}
        silo={silo}
        crops={catalog.crops}
        farmCoins={farm.coins}
        onChanged={() => {
          void reload();
        }}
      />

      <AnimalProductsCard animalProducts={animalProducts} animalTypes={catalog.animalTypes} />

      {showOrchard ? (
        <>
          <h2 className="text-lg font-bold">🌳 Orchard</h2>
          <p className="text-xs text-ink-soft">
            Trees never die and never need water - plant once, collect fruit on a timer, forever.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: FARM_ORCHARD_SLOTS }, (_, slotIndex) => {
              const owned = orchardTrees.find((t) => t.slotIndex === slotIndex);
              return (
                <TreeSlot
                  key={slotIndex}
                  slotIndex={slotIndex}
                  owned={owned}
                  treeTypes={catalog.treeTypes}
                  farmLevel={farm.level}
                  farmCoins={farm.coins}
                  onChanged={() => {
                    void reload();
                  }}
                />
              );
            })}
          </div>
          <FruitStockCard
            fruitStock={fruitStock}
            treeTypes={catalog.treeTypes}
            onChanged={() => {
              void reload();
            }}
          />
        </>
      ) : null}
    </div>
  );
}
