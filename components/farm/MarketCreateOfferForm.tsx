"use client";

import { useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { ANIMAL_PRODUCT_EMOJI, type MarketCatalog } from "@/lib/farm/display";
import type { AnimalProductEntry, FeedStockEntry, FruitStockEntry, MarketItemKind, SiloEntry } from "@/lib/farm/types";

const QUALITIES = ["normal", "good", "excellent", "golden"];
const KIND_LABELS: Record<MarketItemKind, string> = {
  crop: "Crop",
  animal_product: "Animal product",
  crafted_product: "Crafted good",
  feed: "Feed",
  coins: "Coins",
  water: "Water",
  fruit: "Fruit",
  crafted_fruit_product: "Crafted fruit good",
};
// coins/water are scalar resources on farm_states, not catalog/quality-keyed
// items - no item picker, just a quantity.
const SCALAR_KINDS: MarketItemKind[] = ["coins", "water"];

interface ItemOption {
  value: string;
  label: string;
  max?: number;
}

// Tree catalog names are things like "Apple Tree" - fine in the Orchard,
// but confusing in a fruit-quantity label (mirrors FruitStockCard.tsx's
// local fruitName() convention).
function fruitName(name: string | undefined): string {
  return name?.replace(/ Tree$/, "") ?? "";
}

function ownedOptions(
  kind: MarketItemKind,
  { silo, animalProducts, craftedProducts, feedStock, fruitStock, craftedFruitProducts, catalog }: {
    silo: SiloEntry[];
    animalProducts: AnimalProductEntry[];
    craftedProducts: AnimalProductEntry[];
    feedStock: FeedStockEntry[];
    fruitStock: FruitStockEntry[];
    craftedFruitProducts: FruitStockEntry[];
    catalog: MarketCatalog;
  }
): ItemOption[] {
  if (kind === "crop") {
    return silo.map((entry) => {
      const crop = catalog.crops.find((c) => c.id === entry.cropId);
      return { value: `${entry.cropId}:${entry.quality}`, label: `${crop?.emoji ?? ""} ${crop?.name ?? entry.cropId} (${entry.quality}) - have ${entry.quantity}`, max: entry.quantity };
    });
  }
  if (kind === "animal_product") {
    return animalProducts.map((entry) => {
      const animalType = catalog.animalTypes.find((a) => a.id === entry.animalTypeId);
      return {
        value: entry.animalTypeId,
        label: `${ANIMAL_PRODUCT_EMOJI[entry.animalTypeId] ?? ""} ${animalType?.productName ?? entry.animalTypeId} - have ${entry.quantity}`,
        max: entry.quantity,
      };
    });
  }
  if (kind === "crafted_product") {
    return craftedProducts.map((entry) => {
      const animalType = catalog.animalTypes.find((a) => a.id === entry.animalTypeId);
      return {
        value: entry.animalTypeId,
        label: `${animalType?.craftedProductEmoji ?? ""} ${animalType?.craftedProductName ?? entry.animalTypeId} - have ${entry.quantity}`,
        max: entry.quantity,
      };
    });
  }
  if (kind === "feed") {
    return feedStock.map((entry) => {
      const feedType = catalog.feedTypes.find((f) => f.id === entry.feedTypeId);
      return { value: entry.feedTypeId, label: `${feedType?.emoji ?? ""} ${feedType?.name ?? entry.feedTypeId} - have ${entry.quantity}`, max: entry.quantity };
    });
  }
  if (kind === "fruit") {
    return fruitStock.map((entry) => {
      const tree = catalog.treeTypes.find((t) => t.id === entry.treeTypeId);
      return { value: entry.treeTypeId, label: `${tree?.emoji ?? ""} ${fruitName(tree?.name)} - have ${entry.quantity}`, max: entry.quantity };
    });
  }
  if (kind === "crafted_fruit_product") {
    return craftedFruitProducts.map((entry) => {
      const tree = catalog.treeTypes.find((t) => t.id === entry.treeTypeId);
      return {
        value: entry.treeTypeId,
        label: `${tree?.craftedProductEmoji ?? ""} ${tree?.craftedProductName ?? entry.treeTypeId} - have ${entry.quantity}`,
        max: entry.quantity,
      };
    });
  }
  return [];
}

function catalogOptions(kind: MarketItemKind, catalog: MarketCatalog): ItemOption[] {
  if (kind === "crop") {
    return catalog.crops.flatMap((crop) =>
      QUALITIES.map((quality) => ({ value: `${crop.id}:${quality}`, label: `${crop.emoji} ${crop.name} (${quality})` }))
    );
  }
  if (kind === "animal_product") {
    return catalog.animalTypes.map((a) => ({ value: a.id, label: `${ANIMAL_PRODUCT_EMOJI[a.id] ?? a.emoji} ${a.productName}` }));
  }
  if (kind === "crafted_product") {
    return catalog.animalTypes.map((a) => ({ value: a.id, label: `${a.craftedProductEmoji} ${a.craftedProductName}` }));
  }
  if (kind === "feed") {
    return catalog.feedTypes.map((f) => ({ value: f.id, label: `${f.emoji} ${f.name}` }));
  }
  if (kind === "fruit") {
    return catalog.treeTypes.map((t) => ({ value: t.id, label: `${t.emoji} ${fruitName(t.name)}` }));
  }
  if (kind === "crafted_fruit_product") {
    return catalog.treeTypes.map((t) => ({ value: t.id, label: `${t.craftedProductEmoji} ${t.craftedProductName}` }));
  }
  return [];
}

function Side({
  title,
  kind,
  setKind,
  options,
  selected,
  setSelected,
  quantity,
  setQuantity,
  maxQuantity,
}: {
  title: string;
  kind: MarketItemKind;
  setKind: (kind: MarketItemKind) => void;
  options: ItemOption[];
  selected: string;
  setSelected: (value: string) => void;
  quantity: number;
  setQuantity: (value: number) => void;
  maxQuantity?: number;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-ink-soft">{title}</p>
      <select
        value={kind}
        onChange={(e) => setKind(e.target.value as MarketItemKind)}
        className="w-full rounded-lg border border-black/10 bg-card px-2 py-1.5 text-xs"
      >
        {(Object.keys(KIND_LABELS) as MarketItemKind[]).map((k) => (
          <option key={k} value={k}>
            {KIND_LABELS[k]}
          </option>
        ))}
      </select>
      {!SCALAR_KINDS.includes(kind) ? (
        options.length === 0 ? (
          <p className="text-xs text-ink-soft">Nothing available</p>
        ) : (
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="w-full rounded-lg border border-black/10 bg-card px-2 py-1.5 text-xs"
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )
      ) : null}
      <input
        type="number"
        min={1}
        max={maxQuantity}
        value={quantity}
        onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
        className="w-full rounded-lg border border-black/10 bg-card px-2 py-1.5 text-xs tabular-nums"
      />
    </div>
  );
}

export function MarketCreateOfferForm({
  silo,
  animalProducts,
  craftedProducts,
  feedStock,
  fruitStock,
  craftedFruitProducts,
  coins,
  waterAmount,
  catalog,
  onChanged,
}: {
  silo: SiloEntry[];
  animalProducts: AnimalProductEntry[];
  craftedProducts: AnimalProductEntry[];
  feedStock: FeedStockEntry[];
  fruitStock: FruitStockEntry[];
  craftedFruitProducts: FruitStockEntry[];
  coins: number;
  waterAmount: number;
  catalog: MarketCatalog;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [giveKind, setGiveKind] = useState<MarketItemKind>("crop");
  const [giveSelected, setGiveSelected] = useState("");
  const [giveQuantity, setGiveQuantity] = useState(1);
  const [wantKind, setWantKind] = useState<MarketItemKind>("crop");
  const [wantSelected, setWantSelected] = useState("");
  const [wantQuantity, setWantQuantity] = useState(1);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const giveOptions = useMemo(
    () => ownedOptions(giveKind, { silo, animalProducts, craftedProducts, feedStock, fruitStock, craftedFruitProducts, catalog }),
    [giveKind, silo, animalProducts, craftedProducts, feedStock, fruitStock, craftedFruitProducts, catalog]
  );
  const wantOptions = useMemo(() => catalogOptions(wantKind, catalog), [wantKind, catalog]);

  const giveValue = giveSelected || giveOptions[0]?.value || "";
  const wantValue = wantSelected || wantOptions[0]?.value || "";
  const giveMax =
    giveKind === "coins"
      ? coins
      : giveKind === "water"
        ? waterAmount
        : giveOptions.find((o) => o.value === giveValue)?.max;

  function splitCropValue(value: string, kind: MarketItemKind): { itemId: string | null; quality: string | null } {
    if (kind !== "crop") return { itemId: value || null, quality: null };
    const [itemId, quality] = value.split(":");
    return { itemId: itemId ?? null, quality: quality ?? null };
  }

  async function submit() {
    setIsBusy(true);
    setError(null);
    setNotice(null);

    const give = splitCropValue(giveValue, giveKind);
    const want = splitCropValue(wantValue, wantKind);

    const res = await apiFetch("/api/farm/market/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        give: { kind: giveKind, itemId: give.itemId, quality: give.quality, quantity: giveQuantity },
        want: { kind: wantKind, itemId: want.itemId, quality: want.quality, quantity: wantQuantity },
      }),
    });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setIsBusy(false);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    setNotice("Offer created!");
    setTimeout(() => setNotice(null), 2500);
    onChanged();
  }

  const canSubmit =
    giveKind === "coins"
      ? coins >= giveQuantity
      : giveKind === "water"
        ? waterAmount >= giveQuantity
        : giveOptions.length > 0;

  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-bold">➕ Create Offer</h2>
      <div className="grid grid-cols-2 gap-3">
        <Side
          title="You give"
          kind={giveKind}
          setKind={(k) => {
            setGiveKind(k);
            setGiveSelected("");
          }}
          options={giveOptions}
          selected={giveValue}
          setSelected={setGiveSelected}
          quantity={giveQuantity}
          setQuantity={setGiveQuantity}
          maxQuantity={giveMax}
        />
        <Side
          title="You want"
          kind={wantKind}
          setKind={(k) => {
            setWantKind(k);
            setWantSelected("");
          }}
          options={wantOptions}
          selected={wantValue}
          setSelected={setWantSelected}
          quantity={wantQuantity}
          setQuantity={setWantQuantity}
        />
      </div>
      <button
        disabled={isBusy || !canSubmit}
        onClick={submit}
        className="w-full rounded-lg bg-brand-green px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
      >
        Create Offer
      </button>
      {notice ? <p className="text-xs font-semibold text-brand-green-dark">{notice}</p> : null}
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </Card>
  );
}
