"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { NEWS_HEADLINES, TOWN_NAME } from "@/lib/town/news";
import { randomStockQuote, type StockQuote } from "@/lib/town/stocks";
import { randomLotteryNumbers, formatLotteryNumbers } from "@/lib/town/lottery";

// The marquee keyframes move the span 100% of its own width in from the
// right and 100% back out to the left, so a short stock quote and a long
// headline travel very different pixel distances. A fixed animation
// duration (the old 16s) made short text crawl and long text zoom - fix
// it by scaling duration to the measured width, so every item crosses
// the screen at the same pixel-per-second speed.
const MARQUEE_SPEED_PX_PER_SEC = 80;

type TickerItem =
  | { kind: "headline"; text: string }
  | ({ kind: "stock" } & StockQuote)
  | { kind: "lottery"; numbers: number[] };

function tickerKey(item: TickerItem): string {
  if (item.kind === "headline") return `headline:${item.text}`;
  if (item.kind === "stock") return `stock:${item.symbol}:${item.changePercent}`;
  return `lottery:${item.numbers.join("-")}`;
}

function randomTickerItem(excludeKey?: string): TickerItem {
  let item: TickerItem;
  do {
    const roll = Math.random();
    if (roll < 1 / 3) {
      item = { kind: "headline", text: NEWS_HEADLINES[Math.floor(Math.random() * NEWS_HEADLINES.length)] };
    } else if (roll < 2 / 3) {
      item = { kind: "stock", ...randomStockQuote() };
    } else {
      item = { kind: "lottery", numbers: randomLotteryNumbers() };
    }
  } while (tickerKey(item) === excludeKey);
  return item;
}

export function NewsTicker() {
  const [item, setItem] = useState<TickerItem>(() => randomTickerItem());
  const spanRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    const distance = el.offsetWidth * 2;
    el.style.animationDuration = `${distance / MARQUEE_SPEED_PX_PER_SEC}s`;
  }, [item]);

  return (
    <div
      className="sticky top-0 z-20 flex items-center gap-2 overflow-hidden bg-tile-navy px-3 py-1.5"
      aria-hidden="true"
    >
      <span className="shrink-0 text-[10px] font-bold tracking-wide text-brand-gold-light">
        📰 {TOWN_NAME.toUpperCase()} TIMES
      </span>
      <div className="relative h-4 flex-1 overflow-hidden">
        {/* key={tickerKey(item)} remounts the span so the CSS animation restarts
            from the right edge every time the item changes. */}
        <span
          key={tickerKey(item)}
          ref={spanRef}
          className="animate-marquee absolute inset-y-0 whitespace-nowrap text-xs text-white"
          onAnimationEnd={() => setItem((prev) => randomTickerItem(tickerKey(prev)))}
        >
          {item.kind === "headline" ? (
            item.text
          ) : item.kind === "stock" ? (
            <>
              {item.name} ({item.symbol}){" "}
              <span className={item.changePercent >= 0 ? "font-semibold text-brand-green" : "font-semibold text-tile-pink"}>
                {item.changePercent >= 0 ? "▲" : "▼"} {Math.abs(item.changePercent).toFixed(1)}%
              </span>
            </>
          ) : (
            <>
              🎰 {TOWN_NAME} Lottery numbers:{" "}
              <span className="font-semibold text-brand-gold-light">{formatLotteryNumbers(item.numbers)}</span>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
