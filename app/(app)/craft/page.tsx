"use client";

import { useFarm } from "@/components/useFarm";
import { Skeleton } from "@/components/ui/Skeleton";
import { CraftCard } from "@/components/farm/CraftCard";
import { FruitCraftCard } from "@/components/farm/FruitCraftCard";

export default function CraftPage() {
  const { data, isLoading, reload } = useFarm();

  if (isLoading || !data) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const { farm, catalog, animalProducts, productCrafts, craftedProducts, fruitStock, fruitCrafts, craftedFruitProducts } =
    data;
  const lowestTreeLevel = Math.min(...catalog.treeTypes.map((t) => t.levelRequired));
  const showFruitCraft = farm.level >= lowestTreeLevel;

  return (
    <div className="space-y-4 p-5">
      <h1 className="text-lg font-bold">Craft</h1>
      <p className="text-xs text-ink-soft">
        Turn stored animal products into a crafted good - crafting takes time but the result sells for more than the
        raw product.
      </p>
      {catalog.animalTypes.map((animalType) => (
        <CraftCard
          key={animalType.id}
          animalType={animalType}
          ownedQuantity={animalProducts.find((p) => p.animalTypeId === animalType.id)?.quantity ?? 0}
          craftedQuantity={craftedProducts.find((p) => p.animalTypeId === animalType.id)?.quantity ?? 0}
          craft={productCrafts.find((c) => c.animalTypeId === animalType.id)}
          onChanged={() => void reload()}
        />
      ))}

      {showFruitCraft ? (
        <>
          <h2 className="text-lg font-bold">🌳 Fruit Craft</h2>
          <p className="text-xs text-ink-soft">Same idea, using Orchard fruit instead of animal products.</p>
          {catalog.treeTypes.map((treeType) => (
            <FruitCraftCard
              key={treeType.id}
              treeType={treeType}
              ownedQuantity={fruitStock.find((f) => f.treeTypeId === treeType.id)?.quantity ?? 0}
              craftedQuantity={craftedFruitProducts.find((f) => f.treeTypeId === treeType.id)?.quantity ?? 0}
              craft={fruitCrafts.find((c) => c.treeTypeId === treeType.id)}
              onChanged={() => void reload()}
            />
          ))}
        </>
      ) : null}
    </div>
  );
}
