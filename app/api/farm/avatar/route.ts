import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { setAvatarEmoji } from "@/lib/farm/state";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const result = await setAvatarEmoji(userId, body.emoji);
  return NextResponse.json(result);
});
