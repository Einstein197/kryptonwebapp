"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { InfoButton } from "@/components/ui/InfoButton";
import { BuyWithStarsButton } from "@/components/BuyWithStarsButton";
import { WatchAdButton } from "@/components/WatchAdButton";
import type { MilestoneView } from "@/lib/farm/types";
import { FARM_STARS_BOOST_PRICES } from "@/lib/farm/constants";

const VEHICLE_TIER_NAMES: Record<number, string> = {
  1: "Own a Saveiro",
  2: "Own a Mini-caminhão",
  3: "Own a Caminhão",
};

const HOW_TO_COMPLETE: Record<string, string> = {
  lifetime_harvests: "Harvest crops - every harvest you make counts toward this, forever.",
  lifetime_animal_collects: "Collect from your animals - every collection counts toward this, forever.",
  lifetime_crafts_collected: "Collect crafted goods from your Kitchen/Workshop - every collection counts toward this, forever.",
  level: "Reach this player level by earning XP.",
  grid_size: "Expand your farm grid to this size.",
  well_level: "Upgrade your Well to this level.",
  own_all_animals: "Own at least one of every animal type.",
  golden_harvest: "Harvest a Golden crop - a rare random chance on any harvest.",
  vehicle_tier: "Buy this vehicle in Export Contracts.",
  lifetime_export_deliveries: "Deliver cargo in Export Contracts - every delivery trip counts toward this, forever.",
  lifetime_export_quantity: "Deliver cargo in Export Contracts - the total quantity delivered counts toward this, forever.",
  lifetime_fruit_collected: "Collect fruit from Orchard trees - every collection counts toward this, forever.",
  lifetime_fruit_crafted_collected: "Collect crafted fruit goods from the Orchard - every collection counts toward this, forever.",
  lifetime_market_trades_completed: "Complete trades in the Market, as either side - every completed trade counts toward this, forever.",
};

function formatTarget(milestone: MilestoneView): string {
  if (milestone.targetType === "grid_size") return `${milestone.targetValue}x${milestone.targetValue} grid`;
  if (milestone.targetType === "level") return `Level ${milestone.targetValue}`;
  if (milestone.targetType === "well_level") return `Well Lv.${milestone.targetValue}`;
  if (milestone.targetType === "own_all_animals" || milestone.targetType === "golden_harvest") return "";
  if (milestone.targetType === "vehicle_tier") return VEHICLE_TIER_NAMES[milestone.targetValue] ?? "";
  return `${milestone.targetValue}`;
}

export function MilestoneTrackCard({ tiers, onChanged }: { tiers: MilestoneView[]; onChanged: () => void }) {
  const { apiFetch } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function claim(id: string) {
    setBusyId(id);
    setError(null);
    const res = await apiFetch(`/api/farm/challenges/milestones/${id}/claim`, { method: "POST" });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setBusyId(null);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    onChanged();
  }

  const first = tiers[0];
  const activeIndex = tiers.findIndex((t) => !t.claimed);
  const current = activeIndex === -1 ? tiers[tiers.length - 1] : tiers[activeIndex];

  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">
          {first.emoji} {first.track.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
        </h3>
        <span className="text-xs text-ink-soft">
          {tiers.filter((t) => t.claimed).length}/{tiers.length}
        </span>
      </div>
      <div className="flex gap-1">
        {tiers.map((tier) => (
          <div
            key={tier.id}
            className={`h-1.5 flex-1 rounded-full ${tier.claimed ? "bg-brand-gold" : tier.id === current.id ? "bg-brand-green" : "bg-black/10"}`}
          />
        ))}
      </div>
      {activeIndex === -1 ? (
        <p className="text-xs font-semibold text-brand-gold">✓ All tiers complete</p>
      ) : (
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-1.5">
            {current.name}
            {formatTarget(current) ? (
              <span className="text-xs text-ink-soft"> - {formatTarget(current)}</span>
            ) : null}
            <InfoButton title={current.name}>
              <p>{HOW_TO_COMPLETE[current.targetType] ?? "Progress tracks automatically as you play."}</p>
            </InfoButton>
          </span>
          {current.currentValue < current.targetValue ? (
            <span className="shrink-0 text-xs tabular-nums text-ink-soft">
              {Math.min(current.currentValue, current.targetValue)}/{current.targetValue}
            </span>
          ) : (
            <div className="flex shrink-0 items-center gap-1.5">
              <BuyWithStarsButton
                action="double_claim_reward"
                stars={FARM_STARS_BOOST_PRICES.double_claim_reward}
                label="2x"
                payload={{ kind: "milestone", milestoneId: current.id }}
                compact
                onPurchased={onChanged}
              />
              <WatchAdButton
                type="double_claim_reward"
                label="2x (ad)"
                payload={{ kind: "milestone", milestoneId: current.id }}
                compact
                onWatched={onChanged}
              />
              <button
                disabled={busyId === current.id}
                onClick={() => claim(current.id)}
                className="shrink-0 animate-pulse rounded-full bg-brand-green px-3 py-1.5 text-xs font-semibold text-white shadow-sm disabled:animate-none disabled:opacity-60"
              >
                Claim +{current.rewardCoins} coins
              </button>
            </div>
          )}
        </div>
      )}
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </Card>
  );
}
