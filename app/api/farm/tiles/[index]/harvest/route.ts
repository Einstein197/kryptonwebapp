import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { harvestTile } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ index: string }> }>(async (_request, { userId, params }) => {
  const { index } = await params;
  const tileIndex = Number(index);
  if (!Number.isInteger(tileIndex)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await harvestTile(userId, tileIndex);
  return NextResponse.json(result);
});
