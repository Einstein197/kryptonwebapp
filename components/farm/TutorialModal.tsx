"use client";

import { createPortal } from "react-dom";

const STEPS: { emoji: string; title: string; body: string }[] = [
  {
    emoji: "💧",
    title: "Collect water from the Well",
    body: "Your Well makes water automatically over time. Tap \"Collect\" to add it to your tank - you'll need it to water crops. Spend coins to upgrade the Well's production speed or its storage capacity, each up to level 5.",
  },
  {
    emoji: "🌱",
    title: "Plant a crop",
    body: "Tap an empty tile and pick a crop. Each one costs coins and takes time to grow.",
  },
  {
    emoji: "💧",
    title: "Water it before it finishes growing",
    body: "A tile that finishes growing without being watered wilts and dies. Water it any time while it's still growing.",
  },
  {
    emoji: "🌾",
    title: "Harvest when it's ready",
    body: "Once ready, tap the tile and harvest. Quality is rolled randomly - normal, good, excellent, or golden - better quality sells for more.",
  },
  {
    emoji: "🧺",
    title: "Sell from the Silo",
    body: "Harvested crops land in your Silo. Sell them there for coins - that's how you afford more crops, animals, and grid space.",
  },
  {
    emoji: "🐄",
    title: "Grow the Barn",
    body: "Spend coins on animals. Feed them (craft feed in the Feed Mill) and wait for them to produce - then either Sell the product for instant coins, or Keep it.",
  },
  {
    emoji: "🏭",
    title: "Keep products for Premium Feed",
    body: "Products you keep (eggs, wool, milk...) are the ingredient for Premium Feed in the Feed Mill - use it instead of normal feed to cut an animal's wait in half.",
  },
  {
    emoji: "🛠️",
    title: "Or craft them for more coins",
    body: "The Craft tab turns 3 of any kept animal product into a crafted good (like an Omelette or Cheese Wheel) over time - sell it for double what the raw product would fetch instantly.",
  },
  {
    emoji: "⭐",
    title: "Telegram Stars are optional boosts",
    body: "Nothing ever requires spending Stars - but a few can revive a dead tile, refill water, finish growth instantly, or buy bonus coins via \"Get more\" on the Coins card.",
  },
  {
    emoji: "🏆",
    title: "Climb the leaderboard",
    body: "Your rank is based on level and XP from harvesting - not coins, since those are meant to be spent. Check the Leaderboard from your Profile.",
  },
];

export function TutorialModal({ onClose }: { onClose: () => void }) {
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
    >
      <div className="flex max-h-[85vh] w-full max-w-sm flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-black/5 p-4">
          <h2 className="text-base font-bold text-ink">How Krypton Farm works</h2>
          <button onClick={onClose} className="text-xs text-ink-soft">
            Close
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {STEPS.map((step) => (
            <div key={step.title} className="flex gap-3">
              <span className="text-2xl">{step.emoji}</span>
              <div>
                <div className="text-sm font-semibold text-ink">{step.title}</div>
                <p className="text-xs text-ink-soft">{step.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-black/5 p-4">
          <button
            onClick={onClose}
            className="w-full rounded-full bg-brand-green px-5 py-3 text-sm font-semibold text-white active:bg-brand-green-dark"
          >
            Got it, let&apos;s farm!
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
