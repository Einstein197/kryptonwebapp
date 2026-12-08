import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import {
  findOrCreateFarmState,
  getFarmTiles,
  getFarmSilo,
  getFarmAnimals,
  getFarmFeedStock,
  getFarmAnimalProducts,
  getFarmProductCrafts,
  getFarmCraftedProducts,
  getDailyChallenges,
  getMilestones,
  getBattlePassTiers,
  isBattlePassActive,
  getOwnedVehicle,
  getCurrentExportOrder,
  getOwnedThemeIds,
  getFarmOrchardTrees,
  getFarmFruitStock,
  getFarmFruitCrafts,
  getFarmCraftedFruitProducts,
} from "@/lib/farm/state";
import {
  getCropTypes,
  getAnimalTypes,
  getFeedTypes,
  getVehicleTypes,
  getThemeTypes,
  getTreeTypes,
} from "@/lib/farm/catalog";
import { getEarnCoinsWatchedToday, getInstantFinishAllWatchedToday } from "@/lib/farm/ads";
import {
  getTopSuppliersToday,
  getYesterdaysSupplierWinners,
  closeExportDailyLeaderboardIfDue,
} from "@/lib/farm/export-leaderboard";
import { FARM_EARN_COINS_DAILY_LIMIT, FARM_WATCH_AD_INSTANT_FINISH_ALL_DAILY_LIMIT } from "@/lib/farm/constants";

export const GET = withAuth(async (_request, { userId }) => {
  const farm = await findOrCreateFarmState(userId);

  // Must settle before topSuppliersToday/yesterdaysSupplierWinners are read
  // below, so a payout that just happened on this exact request is visible
  // in the same response.
  await closeExportDailyLeaderboardIfDue();

  const [
    tiles,
    silo,
    animals,
    feedStock,
    animalProducts,
    productCrafts,
    craftedProducts,
    crops,
    animalTypes,
    feedTypes,
    vehicleTypes,
    themeTypes,
    treeTypes,
    dailyChallenges,
    battlePassTiers,
    battlePassActive,
    ownedVehicle,
    currentExportOrder,
    ownedThemeIds,
    orchardTrees,
    fruitStock,
    fruitCrafts,
    craftedFruitProducts,
    earnCoinsWatchedToday,
    instantFinishAllWatchedToday,
    topSuppliersToday,
    yesterdaysSupplierWinners,
  ] = await Promise.all([
    getFarmTiles(userId, farm.gridSize),
    getFarmSilo(userId),
    getFarmAnimals(userId),
    getFarmFeedStock(userId),
    getFarmAnimalProducts(userId),
    getFarmProductCrafts(userId),
    getFarmCraftedProducts(userId),
    getCropTypes(),
    getAnimalTypes(),
    getFeedTypes(),
    getVehicleTypes(),
    getThemeTypes(),
    getTreeTypes(),
    getDailyChallenges(userId),
    getBattlePassTiers(userId),
    isBattlePassActive(userId),
    getOwnedVehicle(userId),
    getCurrentExportOrder(userId),
    getOwnedThemeIds(userId),
    getFarmOrchardTrees(userId),
    getFarmFruitStock(userId),
    getFarmFruitCrafts(userId),
    getFarmCraftedFruitProducts(userId),
    getEarnCoinsWatchedToday(userId),
    getInstantFinishAllWatchedToday(userId),
    getTopSuppliersToday(userId),
    getYesterdaysSupplierWinners(userId),
  ]);

  const ownedAnimalTypeCount = new Set(animals.map((animal) => animal.animalTypeId)).size;
  const milestones = await getMilestones(userId, farm, ownedAnimalTypeCount, animalTypes.length, ownedVehicle?.vehicleId ?? null);

  return NextResponse.json({
    farm,
    tiles,
    silo,
    animals,
    feedStock,
    animalProducts,
    productCrafts,
    craftedProducts,
    catalog: { crops, animalTypes, feedTypes, vehicleTypes, themeTypes, treeTypes },
    dailyChallenges,
    milestones,
    battlePassTiers,
    battlePassActive,
    ownedVehicle,
    currentExportOrder,
    topSuppliersToday,
    yesterdaysSupplierWinners,
    ownedThemeIds,
    orchardTrees,
    fruitStock,
    fruitCrafts,
    craftedFruitProducts,
    earnCoins: {
      watchedToday: earnCoinsWatchedToday,
      remainingToday: Math.max(0, FARM_EARN_COINS_DAILY_LIMIT - earnCoinsWatchedToday),
      dailyLimit: FARM_EARN_COINS_DAILY_LIMIT,
    },
    instantFinishAllAds: {
      watchedToday: instantFinishAllWatchedToday,
      remainingToday: Math.max(0, FARM_WATCH_AD_INSTANT_FINISH_ALL_DAILY_LIMIT - instantFinishAllWatchedToday),
      dailyLimit: FARM_WATCH_AD_INSTANT_FINISH_ALL_DAILY_LIMIT,
    },
  });
});
