"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useFarm } from "@/components/useFarm";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { TopSuppliersCard } from "@/components/farm/TopSuppliersCard";
import { exportOrderFlavorText } from "@/lib/farm/export-flavor";

const BUY_ERROR_LABELS: Record<string, string> = {
  level_too_low: "Your level is too low for that vehicle.",
  insufficient_coins: "Not enough coins for that vehicle.",
  already_owned: "You already own this vehicle.",
};

const CONTRIBUTE_ERROR_LABELS: Record<string, string> = {
  no_vehicle: "Buy a vehicle first.",
  vehicle_on_cooldown: "Your vehicle is still cooling down from the last delivery.",
  no_active_order: "No active export order right now.",
  quantity_too_high: "That's more than your vehicle, stock, or the order can take.",
  invalid_quantity: "Enter a valid quantity.",
};

function formatTimeLeft(closesAt: string, now: number): string {
  const ms = new Date(closesAt).getTime() - now;
  if (ms <= 0) return "closing...";
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m left`;
}

function formatCooldown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export default function ExportPage() {
  const { apiFetch } = useAuth();
  const { data, isLoading, reload } = useFarm();
  const [now, setNow] = useState(() => Date.now());
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [quality, setQuality] = useState("normal");
  // A string, not a number: clamping on every keystroke made the field
  // snap back to "1" the instant it was cleared to retype, making it
  // impossible to type a new value. Clamping only happens where the
  // value is actually used (contribute() and the button label) - empty
  // means "use the max".
  const [quantityInput, setQuantityInput] = useState("");

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  async function buyVehicle(vehicleId: string) {
    setIsBusy(true);
    setNotice(null);
    const res = await apiFetch("/api/farm/export/buy-vehicle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vehicleId }),
    });
    const result = await res.json().catch(() => ({ ok: false }));
    setIsBusy(false);
    if (!result.ok) {
      setNotice(BUY_ERROR_LABELS[result.reason] ?? "Couldn't buy that vehicle - try again.");
      return;
    }
    void reload();
    setNotice("✓ Vehicle bought!");
  }

  async function contribute(quantity: number) {
    setIsBusy(true);
    setNotice(null);
    const res = await apiFetch("/api/farm/export/contribute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quality, quantity }),
    });
    const result = await res.json().catch(() => ({ ok: false }));
    setIsBusy(false);
    if (!result.ok) {
      setNotice(CONTRIBUTE_ERROR_LABELS[result.reason] ?? "Couldn't contribute - try again.");
      return;
    }
    setQuantityInput("");
    void reload();
    setNotice(`✓ +${result.rewardedCoins} coins, +${result.rewardedXp} xp!`);
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const {
    farm,
    silo,
    catalog,
    ownedVehicle,
    currentExportOrder,
    battlePassActive,
    topSuppliersToday,
    yesterdaysSupplierWinners,
  } = data;
  const crop = currentExportOrder ? catalog.crops.find((c) => c.id === currentExportOrder.cropId) : null;
  const vehicle = ownedVehicle ? catalog.vehicleTypes.find((v) => v.id === ownedVehicle.vehicleId) : null;

  const stock = crop ? silo.find((s) => s.cropId === crop.id && s.quality === quality)?.quantity ?? 0 : 0;
  const remainingTarget = currentExportOrder
    ? currentExportOrder.targetQuantity - currentExportOrder.totalContributed
    : 0;
  const maxQuantity = Math.max(0, Math.min(vehicle?.cargoCapacity ?? 0, stock, remainingTarget));
  const orderStillOpen = currentExportOrder ? new Date(currentExportOrder.closesAt).getTime() > now : false;
  const cooldownReadyAt =
    vehicle && ownedVehicle?.lastContributedAt
      ? new Date(ownedVehicle.lastContributedAt).getTime() + vehicle.cooldownSeconds * 1000
      : 0;
  const cooldownRemainingMs = Math.max(0, cooldownReadyAt - now);
  const onCooldown = cooldownRemainingMs > 0;
  const canContribute = !!vehicle && !!currentExportOrder && orderStillOpen && !onCooldown && maxQuantity > 0;
  const parsedQuantity = quantityInput === "" ? maxQuantity : Number(quantityInput);
  const effectiveQuantity = Math.max(1, Math.min(maxQuantity || 1, Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : maxQuantity));

  return (
    <div className="space-y-4 p-5">
      <h1 className="text-lg font-bold">🚛 Export Contracts</h1>

      {currentExportOrder && crop ? (
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">🌍 Order for {currentExportOrder.countryName}</span>
            <span className="tabular-nums text-xs text-ink-soft">{formatTimeLeft(currentExportOrder.closesAt, now)}</span>
          </div>
          <p className="text-sm">
            {crop.emoji} {crop.name} - {currentExportOrder.totalContributed}/{currentExportOrder.targetQuantity}
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/10">
            <div
              className="h-full bg-brand-green transition-all"
              style={{
                width: `${Math.min(100, (currentExportOrder.totalContributed / currentExportOrder.targetQuantity) * 100)}%`,
              }}
            />
          </div>
          <p className="text-xs italic text-ink-soft">
            📰 {exportOrderFlavorText(currentExportOrder.id, currentExportOrder.countryName, crop.name)}
          </p>
          {currentExportOrder.myContribution > 0 ? (
            <p className="text-xs text-brand-green-dark">
              ✓ You&apos;ve delivered {currentExportOrder.myContribution} {crop.name} to this order so far.
            </p>
          ) : null}
        </Card>
      ) : (
        <Card className="text-sm text-ink-soft">No active export order right now.</Card>
      )}

      <Card className="space-y-2">
        <h2 className="text-sm font-bold">Your vehicle</h2>
        {vehicle ? (
          <p className="text-sm">
            {vehicle.emoji} {vehicle.name} - carries {vehicle.cargoCapacity} per delivery, every{" "}
            {Math.round(vehicle.cooldownSeconds / 60)}min
            {onCooldown ? ` - cooling down, ready in ${formatCooldown(cooldownRemainingMs / 1000)}` : " - ready"}
          </p>
        ) : (
          <p className="text-xs text-ink-soft">You don&apos;t own a vehicle yet - buy one to start contributing.</p>
        )}
        <div className="space-y-2">
          {catalog.vehicleTypes.map((v) => {
            const isOwned = ownedVehicle?.vehicleId === v.id;
            const isDowngrade = vehicle ? vehicle.cargoCapacity >= v.cargoCapacity : false;
            return (
              <button
                key={v.id}
                disabled={isBusy || isOwned || isDowngrade || farm.level < v.levelRequired || farm.coins < v.costCoins}
                onClick={() => buyVehicle(v.id)}
                className="flex w-full items-center justify-between rounded-lg bg-brand-green-soft px-3 py-2 text-sm disabled:opacity-40"
              >
                <span>
                  {v.emoji} {v.name} (Lv.{v.levelRequired}, {v.cargoCapacity} cargo / {Math.round(v.cooldownSeconds / 60)}min)
                </span>
                <span className="tabular-nums text-ink-soft">{isOwned ? "Owned" : `${v.costCoins} coins`}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {currentExportOrder && crop ? (
        <Card className="space-y-2">
          <h2 className="text-sm font-bold">Contribute</h2>
          <div className="flex items-center gap-2">
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              className="flex-1 rounded-lg bg-bg px-3 py-2 text-sm"
            >
              <option value="normal">Normal</option>
              <option value="good">Good</option>
              <option value="excellent">Excellent</option>
              <option value="golden">Golden</option>
            </select>
            <input
              type="number"
              min={1}
              max={maxQuantity}
              value={quantityInput}
              onChange={(e) => setQuantityInput(e.target.value)}
              placeholder={String(maxQuantity)}
              className="w-20 rounded-lg bg-bg px-3 py-2 text-sm"
            />
            <button
              onClick={() => setQuantityInput(String(maxQuantity))}
              className="shrink-0 rounded-lg bg-brand-green-soft px-2 py-2 text-xs font-semibold text-brand-green-dark"
            >
              Max
            </button>
          </div>
          <p className="text-xs text-ink-soft">
            You have {stock} {quality} {crop.name} in your Silo - up to {maxQuantity} can go on this delivery. You
            can deliver again as many times as you like while the order stays open (leave the field blank for max).
            {battlePassActive ? " Battle Pass doubles your reward." : ""}
          </p>
          <Button disabled={isBusy || !canContribute} onClick={() => contribute(effectiveQuantity)} className="w-full">
            {onCooldown ? `Cooling down (${formatCooldown(cooldownRemainingMs / 1000)})` : `Contribute ${effectiveQuantity}`}
          </Button>
        </Card>
      ) : null}

      {notice ? <p className="text-center text-xs text-brand-green-dark">{notice}</p> : null}

      <TopSuppliersCard topSuppliersToday={topSuppliersToday} yesterdaysSupplierWinners={yesterdaysSupplierWinners} />
    </div>
  );
}
