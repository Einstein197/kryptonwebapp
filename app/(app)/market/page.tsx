"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useFarm } from "@/components/useFarm";
import { Skeleton } from "@/components/ui/Skeleton";
import { Card } from "@/components/ui/Card";
import { InfoButton } from "@/components/ui/InfoButton";
import { MarketCreateOfferForm } from "@/components/farm/MarketCreateOfferForm";
import { MarketOfferRow } from "@/components/farm/MarketOfferRow";
import type { MarketOfferView } from "@/lib/farm/types";

export default function MarketPage() {
  const { apiFetch, status } = useAuth();
  const { data: farmData, isLoading: isFarmLoading, reload: reloadFarm } = useFarm();
  const [offers, setOffers] = useState<MarketOfferView[] | null>(null);

  async function reloadOffers() {
    const res = await apiFetch("/api/farm/market");
    if (res.ok) setOffers((await res.json()).offers);
  }

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;

    (async () => {
      const res = await apiFetch("/api/farm/market");
      if (cancelled || !res.ok) return;
      setOffers((await res.json()).offers);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, apiFetch]);

  function reloadAll() {
    void reloadFarm();
    void reloadOffers();
  }

  if (isFarmLoading || !farmData || offers === null) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const myOffers = offers.filter((o) => o.isMine);
  const otherOffers = offers.filter((o) => !o.isMine);

  return (
    <div className="space-y-4 p-5">
      <div className="flex items-center gap-1.5">
        <h1 className="text-lg font-bold">🤝 Market</h1>
        <InfoButton title="Market">
          <p>Offer an item (coins or water count too) for another item. The item you give is held immediately - you can&apos;t accidentally spend it elsewhere while the offer is open.</p>
          <p>Cancel any time to get it back. Accepting swaps both sides instantly. Max 5 open offers at once.</p>
        </InfoButton>
      </div>

      <MarketCreateOfferForm
        silo={farmData.silo}
        animalProducts={farmData.animalProducts}
        craftedProducts={farmData.craftedProducts}
        feedStock={farmData.feedStock}
        fruitStock={farmData.fruitStock}
        craftedFruitProducts={farmData.craftedFruitProducts}
        coins={farmData.farm.coins}
        waterAmount={farmData.farm.waterAmount}
        catalog={farmData.catalog}
        onChanged={reloadAll}
      />

      {myOffers.length > 0 ? (
        <div className="space-y-2">
          <h2 className="text-sm font-bold">📋 Your Offers</h2>
          <div className="space-y-2">
            {myOffers.map((offer) => (
              <MarketOfferRow key={offer.id} offer={offer} catalog={farmData.catalog} onChanged={reloadAll} />
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <h2 className="text-sm font-bold">🛒 Available Offers</h2>
        {otherOffers.length === 0 ? (
          <Card>
            <p className="text-xs text-ink-soft">No offers from other farmers yet.</p>
          </Card>
        ) : (
          <div className="space-y-2">
            {otherOffers.map((offer) => (
              <MarketOfferRow key={offer.id} offer={offer} catalog={farmData.catalog} onChanged={reloadAll} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
