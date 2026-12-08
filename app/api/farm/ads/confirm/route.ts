import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { grantFarmAdReward } from "@/lib/farm/ads";
import { isAdRewardType } from "@/lib/ads-config";

// Adexora has no server-to-server completion postback (unlike AdsGram), so
// the client itself calls this right after its ad SDK resolves - session-
// authenticated, unlike AdsGram's old secret-authenticated external GET.
export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const rewardType = typeof body?.rewardType === "string" ? body.rewardType : null;

  if (!rewardType || !isAdRewardType(rewardType)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const user = await getUserById(userId);
  if (!user) {
    return NextResponse.json({ error: "user_not_found" }, { status: 404 });
  }

  const result = await grantFarmAdReward(user.telegram_id, rewardType);
  return NextResponse.json(result);
});
