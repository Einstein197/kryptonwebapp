import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { claimDailyChallenge } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ id: string }> }>(async (_request, { userId, params }) => {
  const { id } = await params;
  const result = await claimDailyChallenge(userId, id);
  return NextResponse.json(result);
});
