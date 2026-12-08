import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { buyPvpUpgrade } from "@/lib/farm/pvp-state";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const upgradeId = body?.upgradeId;
  if (typeof upgradeId !== "string") {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await buyPvpUpgrade(userId, upgradeId);
  return NextResponse.json(result);
});
