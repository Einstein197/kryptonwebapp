"use client";

import { useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import type { FruitStockEntry, TreeType } from "@/lib/farm/types";

// Tree catalog names are things like "Apple Tree" - fine for the Orchard
// slot, but "Apple Tree x12" in a fruit inventory reads as if you're
// holding 12 trees. Strip the suffix for display here only.
function fruitName(treeType: TreeType | undefined): string {
  return treeType?.name.replace(/ Tree$/, "") ?? "";
}

export function FruitStockCard({
  fruitStock,
  treeTypes,
  onChanged,
}: {
  fruitStock: FruitStockEntry[];
  treeTypes: TreeType[];
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const isBusyRef = useRef(false);

  async function sellAll(treeTypeId: string, quantity: number) {
    // A ref guard, not just the isBusy state: setIsBusy(true) doesn't
    // take effect until the next render, so a fast double-tap could fire
    // this twice before the button actually disables - the second call
    // then fails with insufficient stock since the first already sold it.
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setIsBusy(true);
    setNotice(null);
    const res = await apiFetch("/api/farm/orchard/sell", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ treeTypeId, quantity }),
    });
    const result = await res.json().catch(() => ({ ok: false }));
    isBusyRef.current = false;
    setIsBusy(false);
    if (!result.ok) {
      setNotice("Couldn't sell - try again.");
      return;
    }
    onChanged();
    setNotice(`✓ Sold ${quantity} fruit!`);
  }

  if (fruitStock.length === 0) {
    return (
      <Card>
        <h2 className="text-sm font-bold">🧺 Fruit Stock</h2>
        <p className="mt-1 text-xs text-ink-soft">Empty - collect fruit from a ready tree in the Orchard.</p>
      </Card>
    );
  }

  return (
    <Card className="space-y-2">
      <h2 className="text-sm font-bold">🧺 Fruit Stock</h2>
      {fruitStock.map((entry) => {
        const treeType = treeTypes.find((t) => t.id === entry.treeTypeId);
        return (
          <div key={entry.treeTypeId} className="flex items-center justify-between text-sm">
            <span>
              {treeType?.emoji} {fruitName(treeType)} x{entry.quantity}
            </span>
            <button
              disabled={isBusy}
              onClick={() => sellAll(entry.treeTypeId, entry.quantity)}
              className="rounded-full bg-brand-green px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
            >
              Sell all (+{(treeType?.fruitSellCoins ?? 0) * entry.quantity})
            </button>
          </div>
        );
      })}
      {notice ? <p className="text-xs text-brand-green-dark">{notice}</p> : null}
    </Card>
  );
}
