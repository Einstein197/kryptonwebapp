import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getPvpLeaderboard } from "@/lib/farm/pvp-state";

export const GET = withAuth(async (_request, { userId }) => {
  const result = await getPvpLeaderboard(userId);
  return NextResponse.json(result);
});
