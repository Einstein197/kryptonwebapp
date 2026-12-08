import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { markTutorialSeen } from "@/lib/farm/state";

export const POST = withAuth(async (_request, { userId }) => {
  await markTutorialSeen(userId);
  return NextResponse.json({ ok: true });
});
