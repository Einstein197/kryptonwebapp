import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { findOrCreatePvpProfile, getPvpUpgrades, getPvpBattleLog } from "@/lib/farm/pvp-state";

export const GET = withAuth(async (_request, { userId }) => {
  const [profile, upgrades, recentBattles] = await Promise.all([
    findOrCreatePvpProfile(userId),
    getPvpUpgrades(userId),
    getPvpBattleLog(userId, 10),
  ]);

  return NextResponse.json({ profile, upgrades, recentBattles });
});
