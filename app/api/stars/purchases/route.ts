import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getStarsPurchases } from "@/lib/farm/stars";

export const GET = withAuth(async (_request, { userId }) => {
  const purchases = await getStarsPurchases(userId);
  return NextResponse.json({ purchases });
});
