import Image from "next/image";
import { pvpTierInfo } from "@/lib/farm/pvp";

export function PvpTierBadge({
  tier,
  size = 24,
  showName = false,
}: {
  tier: number;
  size?: number;
  showName?: boolean;
}) {
  const info = pvpTierInfo(tier);
  return (
    <span className="inline-flex items-center gap-1.5">
      <Image src={info.badgeImage} alt={`${info.emoji} ${info.name}`} width={size} height={size} />
      {showName ? <span className="text-xs font-semibold">{info.name}</span> : null}
    </span>
  );
}
