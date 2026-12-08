"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { InfoButton } from "@/components/ui/InfoButton";
import { BuyWithStarsButton } from "@/components/BuyWithStarsButton";
import { PvpMap } from "@/components/pvp/PvpMap";
import { PvpTargetPanel } from "@/components/pvp/PvpTargetPanel";
import { PvpTierBadge } from "@/components/pvp/PvpTierBadge";
import { secondsUntilNextPvpAttackEnergy } from "@/lib/farm/pvp";
import type { PvpProfileView, PvpTargetView } from "@/lib/farm/types";

export default function PvpPage() {
  const { apiFetch, status } = useAuth();
  const [profile, setProfile] = useState<PvpProfileView | null>(null);
  const [targets, setTargets] = useState<PvpTargetView[] | null>(null);
  const [selected, setSelected] = useState<PvpTargetView | null>(null);
  const [now] = useState(() => Date.now());

  // Exposed for child components to call directly (never from inside an
  // effect - see the mount effect below, which fetches independently to
  // satisfy the set-state-in-effect rule, same split as useFarm.ts's
  // reload()).
  const reload = useCallback(async () => {
    const [stateRes, mapRes] = await Promise.all([apiFetch("/api/pvp/state"), apiFetch("/api/pvp/map")]);
    if (stateRes.ok) setProfile((await stateRes.json()).profile);
    if (mapRes.ok) setTargets((await mapRes.json()).targets);
  }, [apiFetch]);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;

    (async () => {
      const [stateRes, mapRes] = await Promise.all([apiFetch("/api/pvp/state"), apiFetch("/api/pvp/map")]);
      if (cancelled) return;
      if (stateRes.ok) setProfile((await stateRes.json()).profile);
      if (mapRes.ok) setTargets((await mapRes.json()).targets);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, apiFetch]);

  if (!profile || !targets) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const isShielded = !!profile.shieldedUntil && new Date(profile.shieldedUntil).getTime() > now;
  const nextEnergySeconds = secondsUntilNextPvpAttackEnergy(profile.attackEnergy, profile.attackEnergyUpdatedAt);

  return (
    <div className="space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-1.5 text-lg font-bold">
          ⚔️ PVP
          <InfoButton title="PVP">
            <p>
              Attack other farms (or AI-controlled bot farms) to loot coins, xp, and raid their tiles. You can
              only attack a tier equal to or higher than your own - never lower. A Bronze player can gamble on a
              Diamond, but a Diamond can never farm a Bronze.
            </p>
            <p>Losing a defense costs coins and a few raided tiles, and grants a 3h shield so you can&apos;t be attacked non-stop.</p>
          </InfoButton>
        </h1>
        <PvpTierBadge tier={profile.tier} size={28} showName />
      </div>

      <Card className="flex items-center justify-between text-sm">
        <span>⚡ Attack energy: {profile.attackEnergy}/5</span>
        {Number.isFinite(nextEnergySeconds) ? (
          <span className="text-xs text-ink-soft">+1 in {Math.ceil(nextEnergySeconds / 60)}min</span>
        ) : null}
      </Card>

      <PvpMap targets={targets} onSelect={setSelected} />

      <div className="grid grid-cols-3 gap-2">
        <BuyWithStarsButton action="pvp_extend_shield" stars={5} label="Extend Shield" size="sm" onPurchased={reload} />
        <BuyWithStarsButton action="pvp_war_insurance" stars={8} label="War Insurance" size="sm" onPurchased={reload} />
        <BuyWithStarsButton action="pvp_truce" stars={10} label="Truce" size="sm" onPurchased={reload} />
      </div>
      {isShielded ? (
        <p className="text-center text-xs text-brand-green-dark">🛡️ Shielded - you can&apos;t be attacked right now.</p>
      ) : null}

      <div className="flex gap-2 text-xs">
        <Link
          href="/pvp/upgrades"
          className="flex-1 rounded-lg bg-brand-green-soft px-3 py-2 text-center font-semibold text-brand-green-dark"
        >
          🛠️ Upgrades
        </Link>
        <Link
          href="/pvp/history"
          className="flex-1 rounded-lg bg-brand-green-soft px-3 py-2 text-center font-semibold text-brand-green-dark"
        >
          📜 History
        </Link>
        <Link
          href="/pvp/leaderboard"
          className="flex-1 rounded-lg bg-brand-green-soft px-3 py-2 text-center font-semibold text-brand-green-dark"
        >
          🏆 Ranking
        </Link>
      </div>

      {selected ? (
        <PvpTargetPanel target={selected} onClose={() => setSelected(null)} onChanged={reload} />
      ) : null}
    </div>
  );
}
