"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { InfoButton } from "@/components/ui/InfoButton";
import { BuyWithStarsButton } from "@/components/BuyWithStarsButton";
import { WatchAdButton } from "@/components/WatchAdButton";
import type { DailyChallengeView } from "@/lib/farm/types";
import { FARM_STARS_BOOST_PRICES } from "@/lib/farm/constants";

const HOW_TO_COMPLETE: Record<string, string> = {
  harvest: "Harvest any ready crop tiles on your farm.",
  animal_collect: "Collect produce from any of your animals.",
  water: "Water any tiles on your farm.",
  craft_collect: "Collect a finished item from your Kitchen/Workshop once it's done cooking/crafting.",
  sell_crop: "Sell any crops from your Silo in the Market.",
};

export function DailyChallengesCard({
  challenges,
  onChanged,
}: {
  challenges: DailyChallengeView[];
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function claim(id: string) {
    setBusyId(id);
    setError(null);
    const res = await apiFetch(`/api/farm/challenges/daily/${id}/claim`, { method: "POST" });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setBusyId(null);
    if (!result.ok) {
      setError(result.reason ?? "something_went_wrong");
      return;
    }
    onChanged();
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-1.5">
        <h2 className="text-sm font-bold">📅 Daily Challenges</h2>
        <InfoButton title="Daily Challenges">
          <p>Reset every day. Progress is tracked automatically as you play - claim the reward once you hit the target.</p>
        </InfoButton>
      </div>
      {challenges.map((challenge) => {
        const isReady = challenge.progress >= challenge.targetValue && !challenge.claimed;
        const percent = Math.min(100, Math.round((challenge.progress / challenge.targetValue) * 100));
        return (
          <div key={challenge.id} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5">
                {challenge.emoji} {challenge.name}
                <InfoButton title={challenge.name}>
                  <p>{HOW_TO_COMPLETE[challenge.targetType] ?? "Progress tracks automatically as you play."}</p>
                </InfoButton>
              </span>
              <span className="tabular-nums text-xs text-ink-soft">
                {Math.min(challenge.progress, challenge.targetValue)}/{challenge.targetValue}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10">
                <div
                  className={`h-full transition-all ${challenge.claimed ? "bg-brand-gold" : "bg-brand-green"}`}
                  style={{ width: `${challenge.claimed ? 100 : percent}%` }}
                />
              </div>
              {challenge.claimed ? (
                <span className="shrink-0 text-xs font-semibold text-brand-gold">✓ Claimed</span>
              ) : isReady ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <BuyWithStarsButton
                    action="double_claim_reward"
                    stars={FARM_STARS_BOOST_PRICES.double_claim_reward}
                    label="2x"
                    payload={{ kind: "daily_challenge", challengeId: challenge.id }}
                    compact
                    onPurchased={onChanged}
                  />
                  <WatchAdButton
                    type="double_claim_reward"
                    label="2x (ad)"
                    payload={{ kind: "daily_challenge", challengeId: challenge.id }}
                    compact
                    onWatched={onChanged}
                  />
                  <button
                    disabled={busyId === challenge.id}
                    onClick={() => claim(challenge.id)}
                    className="shrink-0 animate-pulse rounded-full bg-brand-green px-3 py-1.5 text-xs font-semibold text-white shadow-sm disabled:animate-none disabled:opacity-60"
                  >
                    Claim +{challenge.rewardCoins}
                    {challenge.rewardXp > 0 ? ` / +${challenge.rewardXp}xp` : ""}
                  </button>
                </div>
              ) : (
                <span className="shrink-0 text-xs text-ink-soft">
                  +{challenge.rewardCoins}
                  {challenge.rewardXp > 0 ? ` / +${challenge.rewardXp}xp` : ""}
                </span>
              )}
            </div>
          </div>
        );
      })}
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
    </Card>
  );
}
