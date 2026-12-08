"use client";

import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { showAdexoraReward } from "@/lib/adexora-client";
import { isAdConfigured, isAdViewingBlockedForUser, type AdRewardType } from "@/lib/ads-config";

const CLICK_COOLDOWN_MS = 60_000;

export function WatchAdButton({
  type,
  label = "Watch ad",
  payload,
  disabled,
  compact = false,
  onWatched,
}: {
  type: AdRewardType;
  label?: string;
  payload?: Record<string, unknown>;
  disabled?: boolean;
  compact?: boolean;
  onWatched: () => void;
}) {
  const { apiFetch, user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Per-button cooldown so a player can't fire off ad watches back to
  // back on the same button - set the moment they click, not after the
  // ad finishes, so a fast/instant no-fill can't bypass it.
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const onCooldown = now < cooldownUntil;

  useEffect(() => {
    if (!onCooldown) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [onCooldown]);

  if (!isAdConfigured() || isAdViewingBlockedForUser(user?.id)) return null;

  const handleClick = async () => {
    setNotice(null);
    setIsLoading(true);
    setCooldownUntil(Date.now() + CLICK_COOLDOWN_MS);

    // Re-validated server-side and recorded as a short-lived "pending"
    // request *before* the ad shows - the confirm step below carries no
    // payload, so this is how it later resolves "revive which tile" etc.
    // (see lib/farm/ads.ts).
    const requestRes = await apiFetch("/api/farm/ads/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rewardType: type, payload }),
    });
    const requestResult = await requestRes.json().catch(() => ({ ok: false }));
    if (!requestResult.ok) {
      setIsLoading(false);
      setNotice("Not available right now - try again.");
      return;
    }

    const result = await showAdexoraReward();
    if (!result.watched) {
      setIsLoading(false);
      setNotice(
        result.reason === "not_loaded"
          ? "Ad isn't ready yet - try again in a moment."
          : "Ad was skipped or unavailable - try again."
      );
      return;
    }

    // Adexora has no server-to-server completion postback (unlike
    // AdsGram), so we confirm directly with our own backend right here -
    // its response is the real, final outcome, not a guess.
    const confirmRes = await apiFetch("/api/farm/ads/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rewardType: type }),
    });
    const confirmResult = await confirmRes.json().catch(() => ({ ok: false }));
    setIsLoading(false);

    if (!confirmResult.ok) {
      setNotice(confirmResult.reason === "daily_limit_reached" ? "Daily limit reached - try again tomorrow." : "Reward not available - try again.");
      return;
    }

    setNotice("Reward granted!");
    onWatched();
  };

  const cooldownSecondsLeft = onCooldown ? Math.ceil((cooldownUntil - now) / 1000) : 0;

  if (compact) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          onClick={handleClick}
          disabled={disabled || isLoading || onCooldown}
          className="shrink-0 rounded-full bg-brand-green px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
        >
          {isLoading ? "..." : onCooldown ? `${cooldownSecondsLeft}s` : label}
        </button>
        {notice ? <p className="text-[10px] text-brand-green-dark">{notice}</p> : null}
      </div>
    );
  }

  // Same compact pill shape as the coin-priced actions next to it
  // (e.g. "Buy 20 water") for both "default" and "sm" - the old
  // full-width rounded-full button took up too much space.
  return (
    <div className="space-y-1">
      <button
        onClick={handleClick}
        disabled={disabled || isLoading || onCooldown}
        className="w-full rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
      >
        {isLoading ? "Loading..." : onCooldown ? `Wait ${cooldownSecondsLeft}s` : label}
      </button>
      {notice ? <p className="text-xs text-brand-green-dark">{notice}</p> : null}
    </div>
  );
}
