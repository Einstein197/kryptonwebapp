"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { useState, type ReactNode } from "react";

const ICON_STROKE = 1.8;

function FarmIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <path d="M12 20V11" strokeLinecap="round" />
      <path d="M12 13c-3-1-5-3.5-5-6.5C10 6.5 12 9 12 13Z" strokeLinejoin="round" />
      <path d="M12 11c3-1 5-3.5 5-6.5C14 4.5 12 7 12 11Z" strokeLinejoin="round" />
      <path d="M5 20h14" strokeLinecap="round" />
    </svg>
  );
}

function BarnIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <path d="M3 10 12 4l9 6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 9v11h14V9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 20v-5h4v5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CraftIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <path d="M14.5 6.5 17 4l3 3-2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m14.5 6.5-10 10v3h3l10-10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m16 8 1.5 1.5" strokeLinecap="round" />
    </svg>
  );
}

function ChallengesIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ContractsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <rect x="2" y="9" width="11" height="8" rx="1" strokeLinejoin="round" />
      <path d="M13 11h3.5L20 14.5V17h-7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="6.5" cy="18" r="1.6" />
      <circle cx="16.5" cy="18" r="1.6" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
    </svg>
  );
}

function MarketIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <path d="M4 7h8l-2.5-2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 7l2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 17h-8l2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 17l-2.5-2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LeaderboardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <path d="M8 21h8" strokeLinecap="round" />
      <path d="M12 17v4" strokeLinecap="round" />
      <path d="M7 4h10v6a5 5 0 0 1-10 0V4Z" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 6H5a2 2 0 0 0 0 4h2M17 6h2a2 2 0 0 1 0 4h-2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" strokeLinecap="round" />
    </svg>
  );
}

function PvpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE}>
      <path d="M4 4l7 7M11 11 4 18M4 4h4M4 4v4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 4l-7 7M13 11l7 7M20 4h-4M20 4v4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ITEMS: { href: string; label: string; icon: () => ReactNode }[] = [
  { href: "/", label: "Farm", icon: FarmIcon },
  { href: "/barn", label: "Barn", icon: BarnIcon },
  { href: "/craft", label: "Craft", icon: CraftIcon },
  { href: "/challenges", label: "Goals", icon: ChallengesIcon },
  { href: "/export", label: "Contracts", icon: ContractsIcon },
  { href: "/pvp", label: "PVP", icon: PvpIcon },
];

const MORE_ITEMS: { href: string; label: string; icon: () => ReactNode }[] = [
  { href: "/market", label: "Market", icon: MarketIcon },
  { href: "/leaderboard", label: "Rank", icon: LeaderboardIcon },
  { href: "/profile", label: "Profile", icon: ProfileIcon },
];

export function BottomNav() {
  const pathname = usePathname();
  const [showMore, setShowMore] = useState(false);
  const moreActive = MORE_ITEMS.some((item) => item.href === pathname);

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-black/5 bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-around py-2">
          {ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className="flex flex-col items-center gap-1 px-2 py-1 text-xs font-medium"
                style={{ color: active ? "var(--color-brand-green)" : "var(--color-ink-soft)" }}
              >
                <span className="h-6 w-6">
                  <Icon />
                </span>
                {label}
              </Link>
            );
          })}
          <button
            onClick={() => setShowMore(true)}
            className="flex flex-col items-center gap-1 px-2 py-1 text-xs font-medium"
            style={{ color: moreActive ? "var(--color-brand-green)" : "var(--color-ink-soft)" }}
          >
            <span className="h-6 w-6">
              <MoreIcon />
            </span>
            More
          </button>
        </div>
      </nav>

      {showMore && typeof document !== "undefined"
        ? createPortal(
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
              onClick={() => setShowMore(false)}
            >
              <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
                <div className="space-y-2 rounded-t-card bg-card p-5 pb-8">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">More</h2>
                    <button onClick={() => setShowMore(false)} className="text-xs text-ink-soft">
                      Close
                    </button>
                  </div>
                  {MORE_ITEMS.map(({ href, label, icon: Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setShowMore(false)}
                      className="flex items-center gap-3 rounded-lg bg-brand-green-soft px-3 py-3 text-sm font-semibold text-brand-green-dark"
                    >
                      <span className="h-5 w-5">
                        <Icon />
                      </span>
                      {label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
