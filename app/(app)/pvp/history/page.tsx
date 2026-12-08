"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { PvpBattleLogEntry } from "@/lib/farm/types";

export default function PvpHistoryPage() {
  const { apiFetch, status } = useAuth();
  const [entries, setEntries] = useState<PvpBattleLogEntry[] | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;

    (async () => {
      const res = await apiFetch("/api/pvp/history");
      if (cancelled || !res.ok) return;
      setEntries((await res.json()).entries);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, apiFetch]);

  const header = (
    <div className="sticky top-7 z-10 flex items-center gap-3 border-b border-black/5 bg-card/95 px-5 py-3 backdrop-blur">
      <Link href="/pvp" className="text-xs font-semibold text-ink-soft">
        ← Back
      </Link>
      <h1 className="text-sm font-bold">📜 Battle history</h1>
    </div>
  );

  if (!entries) {
    return (
      <div>
        {header}
        <div className="space-y-4 p-5">
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div>
      {header}
      <div className="space-y-4 p-5">
      <Card className="space-y-1">
        {entries.length === 0 ? (
          <p className="text-xs text-ink-soft">No battles yet.</p>
        ) : (
          entries.map((entry) => {
            const didIWin = entry.role === "attacker" ? entry.attackerWon : !entry.attackerWon;
            return (
              <div key={entry.id} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm">
                <span className="truncate">
                  {entry.role === "attacker" ? "⚔️" : "🛡️"} {entry.opponentIsBot ? "🤖 " : ""}
                  {entry.opponentName}
                </span>
                <span
                  className={`tabular-nums shrink-0 text-xs font-semibold ${didIWin ? "text-brand-green-dark" : "text-rose-600"}`}
                >
                  {entry.ratingDelta >= 0 ? "+" : ""}
                  {entry.ratingDelta}
                </span>
              </div>
            );
          })
        )}
      </Card>
      </div>
    </div>
  );
}
