"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { PvpTierBadge } from "@/components/pvp/PvpTierBadge";
import type { PvpLeaderboardEntry } from "@/lib/farm/types";

export default function PvpLeaderboardPage() {
  const { apiFetch, status } = useAuth();
  const [entries, setEntries] = useState<PvpLeaderboardEntry[] | null>(null);
  const [myRank, setMyRank] = useState<number | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;

    (async () => {
      const res = await apiFetch("/api/pvp/leaderboard");
      if (cancelled || !res.ok) return;
      const data = await res.json();
      setEntries(data.entries);
      setMyRank(data.myRank);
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
      <h1 className="text-sm font-bold">🏆 PVP Ranking</h1>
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
        <p className="text-xs text-ink-soft">Ranked by PVP rating - bot farms never appear here, only real players.</p>
        <Card className="space-y-1">
          {entries.length === 0 ? (
            <p className="text-xs text-ink-soft">No one has entered PVP yet.</p>
          ) : (
            entries.map((entry) => (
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
                <div className="flex shrink-0 items-center gap-2 text-right text-xs text-ink-soft">
                  <PvpTierBadge tier={entry.tier} size={20} />
                  <span className="tabular-nums font-semibold text-ink">{entry.rating}</span>
                </div>
              </div>
            ))
          )}
        </Card>

        {myRank ? <p className="text-center text-xs text-ink-soft">You&apos;re ranked #{myRank} - keep attacking to climb up!</p> : null}
      </div>
    </div>
  );
}
