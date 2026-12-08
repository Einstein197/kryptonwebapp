import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getFarmLeaderboard } from "@/lib/farm/leaderboard";

export const GET = withAuth(async (_request, { userId }) => {
  const result = await getFarmLeaderboard(userId);
  return NextResponse.json(result);
});
