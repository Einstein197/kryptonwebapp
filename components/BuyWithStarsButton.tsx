"use client";

import { useState } from "react";
import { useAuth } from "./AuthProvider";
import { Button } from "./ui/Button";
import { STARS_BOOSTS_VISIBLE } from "@/lib/farm/constants";

export type StarsBoostAction =
  | "revive_tile"
  | "refill_water"
  | "instant_finish"
  | "double_claim_reward"
  | "pvp_extend_shield"
  | "pvp_war_insurance"
  | "pvp_truce";

/**
 * Replaces the old AdsGram-backed WatchAdButton - same placements
 * (revive/refill/instant-finish/double-claim), paid in Telegram Stars
 * instead of watched as an ad. No per-button cooldown is needed here:
 * that existed only to stop free-ad-watch farming, and a real Stars
 * charge is its own throttle.
 */
export function BuyWithStarsButton({
  action,
  stars,
  label,
  payload,
  disabled,
  compact = false,
  size = "default",
  onPurchased,
}: {
  action: StarsBoostAction;
  stars: number;
  label: string;
  payload?: Record<string, unknown>;
  disabled?: boolean;
  compact?: boolean;
  size?: "default" | "sm";
  onPurchased: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!STARS_BOOSTS_VISIBLE) return null;

  const handleClick = async () => {
    setNotice(null);
    setIsLoading(true);

    const res = await apiFetch("/api/stars/invoice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: "ad_boost", action, payload }),
    });
    const result = await res.json().catch(() => ({ ok: false }));
    if (!result.ok || !result.link) {
      setIsLoading(false);
      setNotice("Not available right now - try again.");
      return;
    }

    const openInvoice = window.Telegram?.WebApp?.openInvoice;
    if (!openInvoice) {
      setIsLoading(false);
      setNotice("Open this in Telegram to pay with Stars.");
      return;
    }

    openInvoice(result.link, (status) => {
      setIsLoading(false);
      if (status !== "paid") return;
      setNotice("Payment received, applying...");
      // Gives the Stars webhook time to land before we re-fetch state.
      setTimeout(() => {
        onPurchased();
        setNotice("✓ Done!");
        setTimeout(() => setNotice(null), 2000);
      }, 2500);
    });
  };

  const fullLabel = `${label} - ${stars} ⭐`;

  if (compact) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          onClick={handleClick}
          disabled={disabled || isLoading}
          className="shrink-0 rounded-full bg-brand-green px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
        >
          {isLoading ? "..." : fullLabel}
        </button>
        {notice ? <p className="text-[10px] text-brand-green-dark">{notice}</p> : null}
      </div>
    );
  }

  if (size === "sm") {
    return (
      <div className="space-y-1">
        <button
          onClick={handleClick}
          disabled={disabled || isLoading}
          className="w-full rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
        >
          {isLoading ? "Loading..." : fullLabel}
        </button>
        {notice ? <p className="text-xs text-brand-green-dark">{notice}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <Button onClick={handleClick} disabled={disabled || isLoading} className="w-full">
        {isLoading ? "Loading..." : fullLabel}
      </Button>
      {notice ? <p className="text-xs text-brand-green-dark">{notice}</p> : null}
    </div>
  );
}
