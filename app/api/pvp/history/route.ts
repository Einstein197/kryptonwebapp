import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getPvpBattleLog } from "@/lib/farm/pvp-state";

export const GET = withAuth(async (_request, { userId }) => {
  const entries = await getPvpBattleLog(userId, 50);
  return NextResponse.json({ entries });
});
