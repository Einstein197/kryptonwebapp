"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { useFarm } from "@/components/useFarm";
import { Card } from "@/components/ui/Card";
import { TutorialModal } from "@/components/farm/TutorialModal";
import { FARM_AVATAR_EMOJIS } from "@/lib/farm/constants";

const THEME_ERROR_LABELS: Record<string, string> = {
  insufficient_coins: "Not enough coins for that theme.",
  already_owned: "You already own that theme.",
};

export default function ProfilePage() {
  const { user, apiFetch } = useAuth();
  const { data, reload } = useFarm();
  const [showTutorial, setShowTutorial] = useState(false);
  const [isBusyTheme, setIsBusyTheme] = useState(false);
  const [themeNotice, setThemeNotice] = useState<string | null>(null);

  async function chooseAvatar(emoji: string) {
    await apiFetch("/api/farm/avatar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    });
    await reload();
  }

  async function chooseTheme(themeId: string, costCoins: number, owned: boolean) {
    setIsBusyTheme(true);
    setThemeNotice(null);
    if (costCoins > 0 && !owned) {
      const buyRes = await apiFetch("/api/farm/theme/buy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeId }),
      });
      const buyResult = await buyRes.json().catch(() => ({ ok: false }));
      if (!buyResult.ok) {
        setIsBusyTheme(false);
        setThemeNotice(THEME_ERROR_LABELS[buyResult.reason] ?? "Couldn't buy that theme - try again.");
        return;
      }
    }
    const setRes = await apiFetch("/api/farm/theme/set", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ themeId }),
    });
    const setResult = await setRes.json().catch(() => ({ ok: false }));
    setIsBusyTheme(false);
    if (!setResult.ok) {
      setThemeNotice(THEME_ERROR_LABELS[setResult.reason] ?? "Couldn't apply that theme - try again.");
      return;
    }
    await reload();
  }

  return (
    <div className="space-y-4 p-5">
      <Card className="bg-brand-green text-white">
        <div className="flex items-center gap-3">
          {user?.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.photoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-lg font-bold">
              {user?.firstName?.[0] ?? "?"}
            </div>
          )}
          <div>
            <div className="text-lg font-bold">{user?.firstName}</div>
            {user?.username ? (
              <span className="inline-block rounded-full bg-white/15 px-2 py-0.5 text-xs">
                @{user.username}
              </span>
            ) : null}
          </div>
        </div>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-sm font-bold">Choose your character</h2>
        <div className="grid grid-cols-4 gap-2">
          {FARM_AVATAR_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => chooseAvatar(emoji)}
              className={`flex aspect-square items-center justify-center rounded-lg text-2xl transition ${
                data?.farm.avatarEmoji === emoji ? "bg-brand-green-soft ring-2 ring-brand-green" : "bg-bg"
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-sm font-bold">Farm Theme</h2>
        <p className="text-xs text-ink-soft">Purely cosmetic - swaps the app&apos;s colors, no gameplay effect.</p>
        <div className="grid grid-cols-2 gap-2">
          {data?.catalog.themeTypes.map((theme) => {
            const owned = theme.costCoins === 0 || !!data.ownedThemeIds.includes(theme.id);
            const active = data.farm.themeId === theme.id;
            return (
              <button
                key={theme.id}
                disabled={isBusyTheme}
                onClick={() => chooseTheme(theme.id, theme.costCoins, owned)}
                className={`flex flex-col items-center gap-1 rounded-lg px-2 py-3 text-xs disabled:opacity-40 ${
                  active ? "bg-brand-green-soft ring-2 ring-brand-green" : "bg-bg"
                }`}
              >
                <span className="text-2xl">{theme.emoji}</span>
                <span className="font-semibold">{theme.name}</span>
                <span className="tabular-nums text-ink-soft">
                  {active ? "Active" : owned ? "Owned" : `${theme.costCoins} coins`}
                </span>
              </button>
            );
          })}
        </div>
        {themeNotice ? <p className="text-xs text-rose-600">{themeNotice}</p> : null}
      </Card>

      <button
        onClick={() => setShowTutorial(true)}
        className="block w-full rounded-card bg-card p-4 text-center text-sm font-semibold text-brand-green-dark shadow-card"
      >
        📖 View tutorial again
      </button>

      <Link
        href="/wiki"
        className="block w-full rounded-card bg-card p-4 text-center text-sm font-semibold text-brand-green-dark shadow-card"
      >
        🌾 Krypton Farm Wiki
      </Link>

      <Link
        href="/battlepass"
        className="block w-full rounded-card bg-brand-gold-light p-4 text-center text-sm font-semibold text-brand-maroon shadow-card"
      >
        🎫 Battle Pass
      </Link>

      <Link
        href="/purchases"
        className="block w-full rounded-card bg-card p-4 text-center text-sm font-semibold text-brand-green-dark shadow-card"
      >
        ⭐ Purchase History
      </Link>

      {showTutorial ? <TutorialModal onClose={() => setShowTutorial(false)} /> : null}
    </div>
  );
}
