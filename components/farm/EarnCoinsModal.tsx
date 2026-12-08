"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/components/AuthProvider";
import { FARM_BUY_COINS_AMOUNT, FARM_BUY_COINS_PRICE_STARS } from "@/lib/farm/constants";

export function EarnCoinsModal({
  onPurchased,
  onClose,
}: {
  onPurchased: () => void;
  onClose: () => void;
}) {
  const { apiFetch } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function buy() {
    setNotice(null);
    setIsLoading(true);

    const res = await apiFetch("/api/stars/invoice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: "buy_coins" }),
    });
    const result = await res.json().catch(() => ({ ok: false }));
    if (!result.ok || !result.link) {
      setIsLoading(false);
      setNotice("Not available right now - try again.");
      return;
    }

    const openInvoice = window.Telegram?.WebApp?.openInvoice;
    if (!openInvoice) {
      setIsLoading(false);
      setNotice("Open this in Telegram to pay with Stars.");
      return;
    }

    openInvoice(result.link, (status) => {
      setIsLoading(false);
      if (status !== "paid") return;
      setNotice("Payment received, applying...");
      setTimeout(() => {
        onPurchased();
        setNotice(`✓ ${FARM_BUY_COINS_AMOUNT} coins added!`);
        setTimeout(onClose, 1500);
      }, 2500);
    });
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
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.85)",
        padding: "1.25rem",
      }}
      onClick={onClose}
    >
      <div className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <Card className="space-y-4 text-center">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Get more coins</h2>
            <button onClick={onClose} className="text-xs text-ink-soft">
              Close
            </button>
          </div>
          <div>
            <div className="text-sm text-ink-soft">Buy coins with Telegram Stars</div>
            <div className="tabular-nums text-3xl font-bold text-brand-green-dark">{FARM_BUY_COINS_AMOUNT} coins</div>
          </div>
          <button
            disabled={isLoading}
            onClick={buy}
            className="w-full rounded-full bg-brand-green px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            {isLoading ? "Loading..." : `Buy - ${FARM_BUY_COINS_PRICE_STARS} ⭐`}
          </button>
          {notice ? <p className="text-xs text-brand-green-dark">{notice}</p> : null}
        </Card>
      </div>
    </div>,
    document.body
  );
}
