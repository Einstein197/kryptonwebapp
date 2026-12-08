import type { TileStatus } from "./tile-status";
import type { Quality } from "./quality-roll";

export interface CropType {
  id: string;
  name: string;
  emoji: string;
  baseCostCoins: number;
  baseSellCoins: number;
  growSeconds: number;
  xpReward: number;
  levelRequired: number;
  isGamble: boolean;
  witherChance: number;
}

export interface FeedType {
  id: string;
  name: string;
  emoji: string;
  craftCostCoins: number;
  craftSeconds: number;
  outputAmount: number;
  animalProductsRequired: number;
  recipeCropId: string | null;
  recipeCropQuantity: number;
}

export interface AnimalType {
  id: string;
  name: string;
  emoji: string;
  baseCostCoins: number;
  feedTypeId: string;
  feedAmountPerCycle: number;
  cooldownSeconds: number;
  productName: string;
  productSellCoins: number;
  levelRequired: number;
  craftedProductName: string;
  craftedProductEmoji: string;
  xpReward: number;
}

export interface FarmState {
  coins: number;
  xp: number;
  level: number;
  gridSize: number;
  waterAmount: number;
  waterCapacity: number;
  wellLevel: number;
  wellStorageLevel: number;
  wellLastCollectedAt: string;
  siloCapacity: number;
  hasSeenTutorial: boolean;
  avatarEmoji: string;
  lifetimeHarvests: number;
  lifetimeAnimalCollects: number;
  lifetimeCraftsCollected: number;
  lifetimeExportDeliveries: number;
  lifetimeExportQuantity: number;
  lifetimeFruitCollected: number;
  lifetimeFruitCraftedCollected: number;
  lifetimeMarketTradesCompleted: number;
  hasGoldenHarvest: boolean;
  battlePassXp: number;
  themeId: string;
}

export interface ThemeType {
  id: string;
  name: string;
  emoji: string;
  costCoins: number;
}

export interface VehicleType {
  id: string;
  name: string;
  emoji: string;
  costCoins: number;
  cargoCapacity: number;
  levelRequired: number;
  cooldownSeconds: number;
}

export interface OwnedVehicleView {
  vehicleId: string;
  lastContributedAt: string | null;
}

export interface ExportOrderView {
  id: number;
  countryName: string;
  cropId: string;
  targetQuantity: number;
  totalContributed: number;
  closesAt: string;
  myContribution: number;
}

export interface BattlePassTierView {
  tier: number;
  xpRequired: number;
  freeRewardCoins: number;
  premiumRewardCoins: number;
  claimedFree: boolean;
  claimedPremium: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  firstName: string;
  username: string | null;
  level: number;
  xp: number;
  isMe: boolean;
}

export interface TopSupplierEntry {
  rank: number;
  firstName: string;
  username: string | null;
  quantity: number;
  isMe: boolean;
}

export interface SupplierPayoutEntry extends TopSupplierEntry {
  coins: number;
  xp: number;
}

export interface FarmTileView {
  tileIndex: number;
  cropId: string | null;
  plantedAt: string | null;
  wateredAt: string | null;
  pvpLockedUntil: string | null;
  status: TileStatus;
}

export interface SiloEntry {
  cropId: string;
  quality: Quality;
  quantity: number;
}

export interface OwnedAnimal {
  id: number;
  slotIndex: number;
  animalTypeId: string;
  fedAt: string | null;
  readyAt: string | null;
  isReady: boolean;
}

export interface FeedStockEntry {
  feedTypeId: string;
  quantity: number;
}

export interface AnimalProductEntry {
  animalTypeId: string;
  quantity: number;
}

export interface ProductCraftEntry {
  animalTypeId: string;
  startedAt: string;
  readyAt: string;
}

export interface TreeType {
  id: string;
  name: string;
  emoji: string;
  baseCostCoins: number;
  levelRequired: number;
  regrowSeconds: number;
  fruitSellCoins: number;
  xpReward: number;
  craftedProductName: string;
  craftedProductEmoji: string;
}

export interface OwnedTree {
  id: number;
  slotIndex: number;
  treeTypeId: string;
  plantedAt: string;
  readyAt: string;
  isReady: boolean;
  removalStartedAt: string | null;
  removalReadyAt: string | null;
}

export interface FruitStockEntry {
  treeTypeId: string;
  quantity: number;
}

export interface FruitCraftEntry {
  treeTypeId: string;
  startedAt: string;
  readyAt: string;
}

export interface DailyChallengeView {
  id: string;
  name: string;
  emoji: string;
  targetType: string;
  targetValue: number;
  rewardCoins: number;
  rewardXp: number;
  progress: number;
  claimed: boolean;
}

export type MarketItemKind =
  | "crop"
  | "animal_product"
  | "crafted_product"
  | "feed"
  | "coins"
  | "water"
  | "fruit"
  | "crafted_fruit_product";

export interface MarketItem {
  kind: MarketItemKind;
  itemId: string | null;
  quality: string | null;
  quantity: number;
}

export interface MarketOfferView {
  id: number;
  offererId: string;
  offererName: string;
  isMine: boolean;
  give: MarketItem;
  want: MarketItem;
  createdAt: string;
}

export interface MilestoneView {
  id: string;
  track: string;
  tier: number;
  name: string;
  emoji: string;
  targetType: string;
  targetValue: number;
  rewardCoins: number;
  currentValue: number;
  claimed: boolean;
}

export interface PvpProfileView {
  rating: number;
  tier: number;
  attackEnergy: number;
  attackEnergyUpdatedAt: string;
  shieldedUntil: string | null;
  insuranceActive: boolean;
}

export type PvpUpgradeCategory = "attack" | "defense";
export type PvpUpgradeBonusType = "flat" | "percent";

export interface PvpUpgradeView {
  id: string;
  category: PvpUpgradeCategory;
  name: string;
  emoji: string;
  tier: number;
  costCoins: number;
  bonusType: PvpUpgradeBonusType;
  bonusValue: number;
  prerequisiteUpgradeId: string | null;
  owned: boolean;
}

export interface PvpTargetView {
  kind: "player" | "bot";
  id: string;
  name: string;
  avatarEmoji: string;
  // Generated via Higgsfield, served through next/image - see
  // public/pvp/bot-avatars/. Only ever set for bot-kind targets; real
  // players keep their chosen FARM_AVATAR_EMOJIS emoji.
  avatarImage: string | null;
  tier: number;
  isShielded: boolean;
  isAttackable: boolean;
  mapX: number;
  mapY: number;
  roughPower: "weak" | "even" | "strong";
  exactDefensePower: number | null;
}

export interface PvpAttackResult {
  ok: boolean;
  reason: string;
  attackerWon: boolean | null;
  ratingDelta: number | null;
  newRating: number | null;
  coinsLooted: number | null;
  xpGained: number | null;
  newLevel: number | null;
  tilesRaided: number | null;
  animalKilled: boolean | null;
  attackerEnergy: number | null;
}

export interface PvpBattleLogEntry {
  id: number;
  role: "attacker" | "defender";
  opponentName: string;
  opponentIsBot: boolean;
  attackerWon: boolean;
  ratingDelta: number;
  coinsLooted: number;
  tilesRaided: number;
  animalKilled: boolean;
  createdAt: string;
}

export interface PvpLeaderboardEntry {
  rank: number;
  firstName: string;
  username: string | null;
  rating: number;
  tier: number;
  isMe: boolean;
}
