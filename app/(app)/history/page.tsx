"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

interface HistoryEntry {
  id: number;
  rewardSats: number;
  viewedAt: string;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HistoryPage() {
  const { apiFetch, status } = useAuth();
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    apiFetch("/api/history")
      .then((res) => (res.ok ? res.json() : { history: [] }))
      .then((data) => setHistory(data.history));
  }, [status, apiFetch]);

  return (
    <div className="space-y-4 p-5">
      <h1 className="text-lg font-bold">History</h1>

      {history === null ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : history.length === 0 ? (
        <p className="text-sm text-ink-soft">You haven&apos;t watched any ads yet.</p>
      ) : (
        <div className="space-y-2">
          {history.map((entry) => (
            <Card key={entry.id} className="flex items-center justify-between py-3">
              <span className="text-sm text-ink-soft">{formatDateTime(entry.viewedAt)}</span>
              <span className="tabular-nums text-sm font-semibold text-brand-green-dark">
                +{entry.rewardSats} sat
              </span>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
