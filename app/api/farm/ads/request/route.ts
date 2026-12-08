import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { requestAdReward } from "@/lib/farm/ads";
import { isAdRewardType } from "@/lib/ads-config";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const rewardType = typeof body?.rewardType === "string" ? body.rewardType : null;
  const payload = typeof body?.payload === "object" && body?.payload !== null ? body.payload : {};

  if (!rewardType || !isAdRewardType(rewardType)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const user = await getUserById(userId);
  if (!user) {
    return NextResponse.json({ error: "user_not_found" }, { status: 404 });
  }

  const result = await requestAdReward(userId, user.telegram_id, rewardType, payload);
  return NextResponse.json(result);
});
