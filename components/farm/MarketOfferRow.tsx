"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { describeMarketItem, type MarketCatalog } from "@/lib/farm/display";
import type { MarketOfferView } from "@/lib/farm/types";

export function MarketOfferRow({
  offer,
  catalog,
  onChanged,
}: {
  offer: MarketOfferView;
  catalog: MarketCatalog;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const give = describeMarketItem(offer.give, catalog);
  const want = describeMarketItem(offer.want, catalog);

  async function run(path: string) {
    setIsBusy(true);
    setError(null);
    const res = await apiFetch(path, { method: "POST" });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setIsBusy(false);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    onChanged();
  }

  return (
    <div className="space-y-1 rounded-lg bg-brand-green-soft/50 p-2.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>
          {give.emoji} {give.label} <span className="text-ink-soft">for</span> {want.emoji} {want.label}
        </span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs text-ink-soft">{offer.isMine ? "Your offer" : `from ${offer.offererName}`}</span>
        <button
          disabled={isBusy}
          onClick={() => run(offer.isMine ? `/api/farm/market/offers/${offer.id}/cancel` : `/api/farm/market/offers/${offer.id}/accept`)}
          className={`rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-40 ${
            offer.isMine ? "bg-black/10 text-ink-soft" : "bg-brand-green text-white"
          }`}
        >
          {offer.isMine ? "Cancel" : "Accept"}
        </button>
      </div>
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </div>
  );
}
