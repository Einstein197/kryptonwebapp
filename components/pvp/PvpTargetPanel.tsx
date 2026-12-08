"use client";

import { useState } from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
import { useAuth } from "@/components/AuthProvider";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { PvpTierBadge } from "./PvpTierBadge";
import type { PvpTargetView } from "@/lib/farm/types";

export function PvpTargetPanel({
  target,
  onClose,
  onChanged,
}: {
  target: PvpTargetView;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function attack() {
    setIsBusy(true);
    setNotice(null);
    const res = await apiFetch("/api/pvp/attack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        target.kind === "bot" ? { defenderBotId: Number(target.id) } : { defenderUserId: target.id }
      ),
    });
    const result = await res.json().catch(() => ({ ok: false, reason: "unknown_error" }));
    setIsBusy(false);
    if (!result.ok) {
      setNotice(result.reason.replaceAll("_", " "));
      return;
    }

    onChanged();
    const parts = [result.attackerWon ? "🏆 Victory!" : "💀 Defeat."];
    parts.push(`${result.ratingDelta >= 0 ? "+" : ""}${result.ratingDelta} rating`);
    if (result.attackerWon) {
      if (result.coinsLooted > 0) parts.push(`+${result.coinsLooted} coins looted`);
      if (result.xpGained > 0) parts.push(`+${result.xpGained} xp`);
      if (result.tilesRaided > 0) parts.push(`${result.tilesRaided} tile(s) raided`);
      if (result.animalKilled) parts.push("1 animal killed");
    }
    setNotice(parts.join(" · "));
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      style={{
        position: "fixed",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 2147483647,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.75)",
      }}
      onClick={onClose}
    >
      <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <Card className="space-y-3 rounded-b-none">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              {target.avatarImage ? (
                <Image src={target.avatarImage} alt={target.avatarEmoji} width={24} height={24} className="rounded-full" />
              ) : (
                <span>{target.avatarEmoji}</span>
              )}
              {target.name}
            </h2>
            <button onClick={onClose} className="text-xs text-ink-soft">
              Close
            </button>
          </div>

          <PvpTierBadge tier={target.tier} size={28} showName />

          <p className="text-xs text-ink-soft">
            Defense:{" "}
            {target.exactDefensePower !== null
              ? target.exactDefensePower
              : target.roughPower === "strong"
                ? "Strong 💪"
                : target.roughPower === "weak"
                  ? "Weak 🐣"
                  : "Even ⚖️"}
          </p>

          <ConfirmButton
            onConfirm={attack}
            disabled={isBusy}
            confirmTitle={`Attack ${target.name}?`}
            confirmMessage="If you win, you'll loot coins, xp, and raid some of their tiles. If you lose, you gain nothing but still spend the attempt. Either way this uses 1 attack energy."
            confirmLabel="Attack"
            className="w-full rounded-full bg-brand-green px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            {isBusy ? "Attacking..." : "⚔️ Attack"}
          </ConfirmButton>

          {notice ? <p className="text-xs font-semibold text-brand-green-dark">{notice}</p> : null}
        </Card>
      </div>
    </div>,
    document.body
  );
}
