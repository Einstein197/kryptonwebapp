import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { cancelMarketOffer } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ id: string }> }>(async (_request, { userId, params }) => {
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isInteger(offerId)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await cancelMarketOffer(userId, offerId);
  return NextResponse.json(result);
});
