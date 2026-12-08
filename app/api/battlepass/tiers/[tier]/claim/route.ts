import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { claimBattlePassTier } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ tier: string }> }>(async (_request, { userId, params }) => {
  const { tier } = await params;
  const tierNumber = Number(tier);
  if (!Number.isInteger(tierNumber)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await claimBattlePassTier(userId, tierNumber);
  return NextResponse.json(result);
});
