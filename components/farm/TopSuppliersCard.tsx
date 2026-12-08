import { Card } from "@/components/ui/Card";
import type { SupplierPayoutEntry, TopSupplierEntry } from "@/lib/farm/types";

function SupplierRow({ entry, trailing }: { entry: TopSupplierEntry; trailing: string }) {
  return (
    <div className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${entry.isMe ? "bg-brand-green-soft" : ""}`}>
      <div className="flex min-w-0 items-center gap-2">
        <span className="w-5 shrink-0 tabular-nums text-ink-soft">#{entry.rank}</span>
        <span className="truncate font-semibold">{entry.firstName}</span>
        {entry.username ? <span className="shrink-0 truncate text-xs text-ink-soft">@{entry.username}</span> : null}
      </div>
      <span className="shrink-0 tabular-nums text-xs text-ink-soft">{trailing}</span>
    </div>
  );
}

export function TopSuppliersCard({
  topSuppliersToday,
  yesterdaysSupplierWinners,
}: {
  topSuppliersToday: TopSupplierEntry[];
  yesterdaysSupplierWinners: SupplierPayoutEntry[];
}) {
  if (topSuppliersToday.length === 0 && yesterdaysSupplierWinners.length === 0) return null;

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-sm font-bold">🏅 Top Suppliers - today</h2>
        <p className="text-xs text-ink-soft">
          The top 5 by units exported get a coin + xp prize when the day ends (doubled with Battle Pass).
        </p>
      </div>
      {topSuppliersToday.length === 0 ? (
        <p className="text-xs text-ink-soft">No deliveries yet today - be the first!</p>
      ) : (
        <div className="space-y-1">
          {topSuppliersToday.map((entry) => (
            <SupplierRow key={entry.rank} entry={entry} trailing={`${entry.quantity} units`} />
          ))}
        </div>
      )}
      {yesterdaysSupplierWinners.length > 0 ? (
        <div className="space-y-1 border-t border-black/10 pt-2">
          <h3 className="text-xs font-bold text-ink-soft">Yesterday&apos;s winners</h3>
          {yesterdaysSupplierWinners.map((entry) => (
            <SupplierRow key={entry.rank} entry={entry} trailing={`+${entry.coins} coins, +${entry.xp} xp`} />
          ))}
        </div>
      ) : null}
    </Card>
  );
}
