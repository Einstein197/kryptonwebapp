"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { PvpUpgradeView } from "@/lib/farm/types";

function describeBonus(upgrade: PvpUpgradeView): string {
  if (upgrade.bonusValue === 0) return "special";
  return upgrade.bonusType === "percent" ? `+${Math.round(upgrade.bonusValue * 100)}%` : `+${upgrade.bonusValue}`;
}

const SECTIONS: { category: "defense" | "attack"; title: string }[] = [
  { category: "defense", title: "🛡️ Defense" },
  { category: "attack", title: "⚔️ Attack" },
];

export default function PvpUpgradesPage() {
  const { apiFetch, status } = useAuth();
  const [upgrades, setUpgrades] = useState<PvpUpgradeView[] | null>(null);
  const [farmCoins, setFarmCoins] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Exposed for buy() to call directly (never from inside an effect - the
  // mount effect below fetches independently, same split as useFarm.ts's
  // reload()).
  const reload = useCallback(async () => {
    const [stateRes, farmRes] = await Promise.all([apiFetch("/api/pvp/state"), apiFetch("/api/farm/state")]);
    if (stateRes.ok) setUpgrades((await stateRes.json()).upgrades);
    if (farmRes.ok) setFarmCoins((await farmRes.json()).farm.coins);
  }, [apiFetch]);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;

    (async () => {
      const [stateRes, farmRes] = await Promise.all([apiFetch("/api/pvp/state"), apiFetch("/api/farm/state")]);
      if (cancelled) return;
      if (stateRes.ok) setUpgrades((await stateRes.json()).upgrades);
      if (farmRes.ok) setFarmCoins((await farmRes.json()).farm.coins);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, apiFetch]);

  async function buy(upgradeId: string) {
    setIsBusy(true);
    setError(null);
    const res = await apiFetch("/api/pvp/upgrades/buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ upgradeId }),
    });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setIsBusy(false);
    if (!result.ok) {
      setError(result.message ? `${result.reason}: ${result.message}` : (result.reason ?? "something_went_wrong"));
      return;
    }
    await reload();
  }

  const header = (
    <div className="sticky top-7 z-10 flex items-center gap-3 border-b border-black/5 bg-card/95 px-5 py-3 backdrop-blur">
      <Link href="/pvp" className="text-xs font-semibold text-ink-soft">
        ← Back
      </Link>
      <h1 className="text-sm font-bold">🛠️ PVP Upgrades</h1>
    </div>
  );

  if (!upgrades) {
    return (
      <div>
        {header}
        <div className="space-y-4 p-5">
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const ownedIds = new Set(upgrades.filter((upgrade) => upgrade.owned).map((upgrade) => upgrade.id));
  function isBuyable(upgrade: PvpUpgradeView): boolean {
    if (upgrade.owned) return false;
    if (upgrade.prerequisiteUpgradeId && !ownedIds.has(upgrade.prerequisiteUpgradeId)) return false;
    return farmCoins >= upgrade.costCoins;
  }

  return (
    <div>
      {header}
      <div className="space-y-4 p-5">
      {SECTIONS.map(({ category, title }) => (
        <Card key={category} className="space-y-1">
          <h2 className="text-sm font-bold">{title}</h2>
          {upgrades
            .filter((upgrade) => upgrade.category === category)
            .map((upgrade) => (
              <button
                key={upgrade.id}
                disabled={isBusy || upgrade.owned || !isBuyable(upgrade)}
                onClick={() => buy(upgrade.id)}
                className="flex w-full items-center justify-between rounded-lg bg-brand-green-soft px-3 py-2 text-sm disabled:opacity-40"
              >
                <span>
                  {upgrade.emoji} {upgrade.name} ({describeBonus(upgrade)})
                </span>
                <span className="tabular-nums text-ink-soft">
                  {upgrade.owned ? "✓ Owned" : `${upgrade.costCoins} coins`}
                </span>
              </button>
            ))}
        </Card>
      ))}
      {error ? <p className="text-xs text-rose-600">{error.replaceAll("_", " ")}</p> : null}
      </div>
    </div>
  );
}
