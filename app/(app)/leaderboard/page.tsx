"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { LeaderboardEntry } from "@/lib/farm/types";

export default function LeaderboardPage() {
  const { apiFetch, status } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [myRank, setMyRank] = useState<number | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;

    (async () => {
      const res = await apiFetch("/api/farm/leaderboard");
      if (cancelled || !res.ok) return;
      const data = await res.json();
      setEntries(data.entries);
      setMyRank(data.myRank);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, apiFetch]);

  return (
    <div className="space-y-4 p-5">
      <h1 className="text-lg font-bold">🏆 Leaderboard</h1>
      <p className="text-xs text-ink-soft">
        Ranked by level and XP earned from harvesting - not coins, since those are meant to be spent.
      </p>

      {entries === null ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card className="space-y-1">
          {entries.map((entry) => (
            <div
              key={entry.rank}
              className={`flex items-center justify-between rounded-lg px-2 py-2 text-sm ${
                entry.isMe ? "bg-brand-green-soft" : ""
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="w-6 shrink-0 tabular-nums text-ink-soft">#{entry.rank}</span>
                <span className="truncate font-semibold">{entry.firstName}</span>
                {entry.username ? <span className="shrink-0 truncate text-xs text-ink-soft">@{entry.username}</span> : null}
              </div>
              <div className="shrink-0 text-right text-xs text-ink-soft">
                <div className="tabular-nums font-semibold text-ink">Lv.{entry.level}</div>
                <div className="tabular-nums">{entry.xp} xp</div>
              </div>
            </div>
          ))}
        </Card>
      )}

      {myRank ? (
        <p className="text-center text-xs text-ink-soft">You&apos;re ranked #{myRank} - keep harvesting to climb up!</p>
      ) : null}
    </div>
  );
}
