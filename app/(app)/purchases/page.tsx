"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

interface PurchaseEntry {
  id: number;
  product: "battle_pass" | "buy_coins" | "ad_boost";
  action: string | null;
  starsAmount: number;
  status: "pending" | "processing" | "completed" | "failed";
  error: string | null;
  createdAt: string;
  completedAt: string | null;
}

const ACTION_LABELS: Record<string, string> = {
  battle_pass: "Battle Pass (30 days)",
  buy_coins: "Coins",
  revive_tile: "Revive tile",
  refill_water: "Refill water",
  instant_finish: "Finish now",
  double_claim_reward: "Double reward",
};

const STATUS_STYLE: Record<PurchaseEntry["status"], string> = {
  pending: "bg-brand-gold-light text-brand-maroon",
  processing: "bg-brand-gold-light text-brand-maroon",
  completed: "bg-brand-green-soft text-brand-green-dark",
  failed: "bg-rose-100 text-rose-600",
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PurchasesPage() {
  const { apiFetch, status } = useAuth();
  const [purchases, setPurchases] = useState<PurchaseEntry[] | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    apiFetch("/api/stars/purchases")
      .then((res) => (res.ok ? res.json() : { purchases: [] }))
      .then((data) => setPurchases(data.purchases));
  }, [status, apiFetch]);

  return (
    <div className="space-y-4 p-5">
      <h1 className="text-lg font-bold">⭐ Purchase History</h1>
      <p className="text-xs text-ink-soft">
        Every Stars purchase, including ones still being applied. If something ever shows &quot;failed&quot; after
        you were charged, let support know - that&apos;s the proof we need to credit you.
      </p>

      {purchases === null ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : purchases.length === 0 ? (
        <p className="text-sm text-ink-soft">No purchases yet.</p>
      ) : (
        <div className="space-y-2">
          {purchases.map((purchase) => (
            <Card key={purchase.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <div className="font-semibold">{ACTION_LABELS[purchase.action ?? purchase.product] ?? purchase.product}</div>
                <div className="text-xs text-ink-soft">{formatDateTime(purchase.createdAt)}</div>
                {purchase.status === "failed" && purchase.error ? (
                  <div className="text-xs text-rose-600">{purchase.error.slice(0, 120)}</div>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="tabular-nums text-xs text-ink-soft">{purchase.starsAmount} ⭐</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[purchase.status]}`}>
                  {purchase.status}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
