"use client";

import Image from "next/image";
import type { PvpTargetView } from "@/lib/farm/types";
import { PvpTierBadge } from "./PvpTierBadge";

export function PvpMap({
  targets,
  onSelect,
}: {
  targets: PvpTargetView[];
  onSelect: (target: PvpTargetView) => void;
}) {
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-card bg-brand-green-soft">
      <Image src="/pvp/map-background.png" alt="" fill sizes="(max-width: 448px) 100vw, 448px" className="object-cover" priority />
      {targets.map((target) => (
        <button
          key={`${target.kind}-${target.id}`}
          type="button"
          onClick={() => target.isAttackable && onSelect(target)}
          disabled={!target.isAttackable}
          className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 disabled:opacity-40"
          style={{ left: `${target.mapX}%`, top: `${target.mapY}%` }}
        >
          {target.avatarImage ? (
            <Image
              src={target.avatarImage}
              alt={target.avatarEmoji}
              width={28}
              height={28}
              className="rounded-full shadow"
            />
          ) : (
            <span className="text-lg drop-shadow">{target.avatarEmoji}</span>
          )}
          <PvpTierBadge tier={target.tier} size={16} />
          {target.isShielded ? <span className="text-[10px]">🛡️</span> : null}
        </button>
      ))}
    </div>
  );
}
