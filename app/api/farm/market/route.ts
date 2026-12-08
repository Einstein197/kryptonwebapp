import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getMarketOffers } from "@/lib/farm/market";

export const GET = withAuth(async (_request, { userId }) => {
  const offers = await getMarketOffers(userId);
  return NextResponse.json({ offers });
});
