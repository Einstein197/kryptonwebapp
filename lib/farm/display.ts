import type { AnimalType, CropType, FeedType, MarketItem, TreeType } from "./types";

// Catalog's `emoji` field on an animal is the animal's own icon (e.g. 🐔),
// not the product it drops - map each animal to the icon of what it
// actually produces instead.
export const ANIMAL_PRODUCT_EMOJI: Record<string, string> = {
  chicken: "🥚",
  sheep: "🧶",
  pig: "🍄",
  cow: "🥛",
  horse: "🧲",
};

export interface MarketCatalog {
  crops: CropType[];
  animalTypes: AnimalType[];
  feedTypes: FeedType[];
  treeTypes: TreeType[];
}

export function describeMarketItem(item: MarketItem, catalog: MarketCatalog): { emoji: string; label: string } {
  if (item.kind === "coins") {
    return { emoji: "🪙", label: `${item.quantity} coins` };
  }
  if (item.kind === "water") {
    return { emoji: "💧", label: `${item.quantity} water` };
  }
  if (item.kind === "crop") {
    const crop = catalog.crops.find((c) => c.id === item.itemId);
    return { emoji: crop?.emoji ?? "🌾", label: `${item.quantity}x ${crop?.name ?? item.itemId} (${item.quality})` };
  }
  if (item.kind === "animal_product") {
    const animalType = catalog.animalTypes.find((a) => a.id === item.itemId);
    return {
      emoji: (item.itemId ? ANIMAL_PRODUCT_EMOJI[item.itemId] : undefined) ?? animalType?.emoji ?? "📦",
      label: `${item.quantity}x ${animalType?.productName ?? item.itemId}`,
    };
  }
  if (item.kind === "crafted_product") {
    const animalType = catalog.animalTypes.find((a) => a.id === item.itemId);
    return {
      emoji: animalType?.craftedProductEmoji ?? "📦",
      label: `${item.quantity}x ${animalType?.craftedProductName ?? item.itemId}`,
    };
  }
  if (item.kind === "fruit" || item.kind === "crafted_fruit_product") {
    const tree = catalog.treeTypes.find((t) => t.id === item.itemId);
    const name = item.kind === "fruit" ? tree?.name.replace(/ Tree$/, "") : tree?.craftedProductName;
    const emoji = item.kind === "fruit" ? (tree?.emoji ?? "🍉") : (tree?.craftedProductEmoji ?? "📦");
    return { emoji, label: `${item.quantity}x ${name ?? item.itemId}` };
  }
  const feedType = catalog.feedTypes.find((f) => f.id === item.itemId);
  return { emoji: feedType?.emoji ?? "🌾", label: `${item.quantity}x ${feedType?.name ?? item.itemId}` };
}
