"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useFarm } from "@/components/useFarm";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { FARM_BATTLE_PASS_PRICE_STARS } from "@/lib/farm/constants";

export default function BattlePassPage() {
  const { apiFetch } = useAuth();
  const { data, isLoading, reload } = useFarm();
  const [isBusy, setIsBusy] = useState(false);
  const [busyTier, setBusyTier] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function subscribe() {
    setIsBusy(true);
    setError(null);
    const res = await apiFetch("/api/stars/invoice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: "battle_pass" }),
    });
    const result = await res.json().catch(() => ({ ok: false }));
    if (!result.ok || !result.link) {
      setIsBusy(false);
      setError("something_went_wrong");
      return;
    }

    const openInvoice = window.Telegram?.WebApp?.openInvoice;
    if (!openInvoice) {
      setIsBusy(false);
      setError("open_this_in_telegram");
      return;
    }

    openInvoice(result.link, (status) => {
      setIsBusy(false);
      if (status === "paid") {
        // Gives the Telegram Stars webhook time to land before refetching.
        setTimeout(reload, 2500);
      }
    });
  }

  async function claimTier(tier: number) {
    setBusyTier(tier);
    setError(null);
    const res = await apiFetch(`/api/battlepass/tiers/${tier}/claim`, { method: "POST" });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setBusyTier(null);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    void reload();
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const { battlePassTiers, battlePassActive, farm } = data;

  return (
    <div className="space-y-4 p-5">
      <h1 className="text-lg font-bold">🎫 Battle Pass</h1>

      <Card className={battlePassActive ? "bg-brand-gold-light space-y-2" : "space-y-2"}>
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">{battlePassActive ? "Pass active" : "No active pass"}</span>
          <span className="tabular-nums text-xs text-ink-soft">{farm.battlePassXp} pass xp</span>
        </div>
        <p className="text-xs text-ink-soft">
          Every tier pays a free reward once you reach it. A pass doubles every tier&apos;s reward for 30 days,
          including ones you&apos;ve already passed but hadn&apos;t fully claimed.
        </p>
        {!battlePassActive ? (
          <button
            disabled={isBusy}
            onClick={subscribe}
            className="w-full rounded-lg bg-brand-green px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            Get Battle Pass - {FARM_BATTLE_PASS_PRICE_STARS} ⭐ / 30 days
          </button>
        ) : null}
        {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
      </Card>

      <div className="space-y-2">
        {battlePassTiers.map((tier) => {
          const isReady = farm.battlePassXp >= tier.xpRequired;
          const canClaimFree = isReady && !tier.claimedFree;
          const canClaimPremium = isReady && battlePassActive && !tier.claimedPremium;
          const canClaim = canClaimFree || canClaimPremium;
          const fullyClaimed = tier.claimedFree && (tier.claimedPremium || !battlePassActive);

          return (
            <Card key={tier.tier} className="flex items-center justify-between gap-2 text-sm">
              <div>
                <div className="font-semibold">Tier {tier.tier}</div>
                <div className="text-xs text-ink-soft">
                  {tier.xpRequired} pass xp - {tier.freeRewardCoins} coins free, {tier.premiumRewardCoins} with pass
                </div>
              </div>
              {canClaim ? (
                <button
                  disabled={busyTier === tier.tier}
                  onClick={() => claimTier(tier.tier)}
                  className="shrink-0 animate-pulse rounded-full bg-brand-green px-3 py-1.5 text-xs font-semibold text-white shadow-sm disabled:animate-none disabled:opacity-60"
                >
                  Claim
                </button>
              ) : fullyClaimed ? (
                <span className="shrink-0 text-xs font-semibold text-brand-gold">✓ Claimed</span>
              ) : (
                <span className="shrink-0 text-xs tabular-nums text-ink-soft">
                  {Math.min(farm.battlePassXp, tier.xpRequired)}/{tier.xpRequired}
                </span>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
