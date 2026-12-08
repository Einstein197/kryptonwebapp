"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import type {
  FarmState,
  FarmTileView,
  SiloEntry,
  OwnedAnimal,
  FeedStockEntry,
  AnimalProductEntry,
  ProductCraftEntry,
  CropType,
  AnimalType,
  FeedType,
  DailyChallengeView,
  MilestoneView,
  BattlePassTierView,
  VehicleType,
  OwnedVehicleView,
  ExportOrderView,
  TopSupplierEntry,
  SupplierPayoutEntry,
  ThemeType,
  TreeType,
  OwnedTree,
  FruitStockEntry,
  FruitCraftEntry,
} from "@/lib/farm/types";

export interface FarmData {
  farm: FarmState;
  tiles: FarmTileView[];
  silo: SiloEntry[];
  animals: OwnedAnimal[];
  feedStock: FeedStockEntry[];
  animalProducts: AnimalProductEntry[];
  productCrafts: ProductCraftEntry[];
  craftedProducts: AnimalProductEntry[];
  catalog: {
    crops: CropType[];
    animalTypes: AnimalType[];
    feedTypes: FeedType[];
    vehicleTypes: VehicleType[];
    themeTypes: ThemeType[];
    treeTypes: TreeType[];
  };
  dailyChallenges: DailyChallengeView[];
  milestones: MilestoneView[];
  battlePassTiers: BattlePassTierView[];
  battlePassActive: boolean;
  ownedVehicle: OwnedVehicleView | null;
  currentExportOrder: ExportOrderView | null;
  topSuppliersToday: TopSupplierEntry[];
  yesterdaysSupplierWinners: SupplierPayoutEntry[];
  ownedThemeIds: string[];
  orchardTrees: OwnedTree[];
  fruitStock: FruitStockEntry[];
  fruitCrafts: FruitCraftEntry[];
  craftedFruitProducts: FruitStockEntry[];
  earnCoins: { watchedToday: number; remainingToday: number; dailyLimit: number };
  instantFinishAllAds: { watchedToday: number; remainingToday: number; dailyLimit: number };
}

export function useFarm() {
  const { apiFetch, status } = useAuth();
  const [data, setData] = useState<FarmData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    const res = await apiFetch("/api/farm/state");
    if (res.ok) setData(await res.json());
    setIsLoading(false);
  }, [apiFetch]);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;

    (async () => {
      const res = await apiFetch("/api/farm/state");
      if (cancelled) return;
      if (res.ok) setData(await res.json());
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, apiFetch]);

  return { data, isLoading, reload };
}
