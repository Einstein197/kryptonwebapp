import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { refreshPvpBotsIfDue, getPvpMapTargets } from "@/lib/farm/pvp-state";

export const GET = withAuth(async (_request, { userId }) => {
  // Must settle before getPvpMapTargets reads pvp_bots below, so a
  // rotation that just happened on this exact request is visible in the
  // same response - mirrors closeExportDailyLeaderboardIfDue's call site.
  await refreshPvpBotsIfDue();

  const targets = await getPvpMapTargets(userId);
  return NextResponse.json({ targets });
});
