import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { acceptMarketOffer } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ id: string }> }>(async (_request, { userId, params }) => {
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isInteger(offerId)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await acceptMarketOffer(userId, offerId);
  return NextResponse.json(result);
});
