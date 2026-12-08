import type { ReactNode } from "react";

const TONE_CLASSES = {
  green: "bg-brand-green text-white",
  gold: "bg-brand-gold text-brand-maroon",
  navy: "bg-tile-navy text-white",
  orange: "bg-tile-orange text-white",
  pink: "bg-tile-pink text-white",
} as const;

export type StatTileTone = keyof typeof TONE_CLASSES;

export function StatTile({
  label,
  value,
  sub,
  tone = "navy",
  className = "",
  action = null,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: StatTileTone;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <div className={`rounded-card p-4 ${TONE_CLASSES[tone]} ${className}`}>
      <div className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</div>
      <div className="tabular-nums mt-1 text-2xl font-bold">{value}</div>
      {sub ? <div className="mt-0.5 text-xs opacity-80">{sub}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
