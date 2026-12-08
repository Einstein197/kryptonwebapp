"use client";

import { Card } from "@/components/ui/Card";
import { InfoButton } from "@/components/ui/InfoButton";
import type { AnimalProductEntry, AnimalType } from "@/lib/farm/types";
import { ANIMAL_PRODUCT_EMOJI } from "@/lib/farm/display";

export function AnimalProductsCard({
  animalProducts,
  animalTypes,
}: {
  animalProducts: AnimalProductEntry[];
  animalTypes: AnimalType[];
}) {
  const infoButton = (
    <InfoButton title="Animal Products">
      <p>Products you choose to &quot;Keep&quot; instead of selling when collecting from an animal land here.</p>
      <p>Use them as Premium Feed ingredients (3 products = 1 Premium Feed) or feed 3 of one type into Craft for a processed good worth more than selling the raw product.</p>
    </InfoButton>
  );

  if (animalProducts.length === 0) {
    return (
      <Card>
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-bold">🐶 Animal Products</h2>
          {infoButton}
        </div>
        <p className="mt-1 text-xs text-ink-soft">
          Empty - choose &quot;Keep&quot; instead of selling when you collect from an animal.
        </p>
      </Card>
    );
  }

  return (
    <Card className="space-y-2">
      <div className="flex items-center gap-1.5">
        <h2 className="text-sm font-bold">🐶 Animal Products</h2>
        {infoButton}
      </div>
      {animalProducts.map((entry) => {
        const animalType = animalTypes.find((a) => a.id === entry.animalTypeId);
        return (
          <div key={entry.animalTypeId} className="flex items-center justify-between text-sm">
            <span>
              {ANIMAL_PRODUCT_EMOJI[entry.animalTypeId] ?? animalType?.emoji} {animalType?.productName ?? entry.animalTypeId}
            </span>
            <span className="tabular-nums text-ink-soft">x{entry.quantity}</span>
          </div>
        );
      })}
    </Card>
  );
}
