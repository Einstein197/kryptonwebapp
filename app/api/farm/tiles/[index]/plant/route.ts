import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { plantTile } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ index: string }> }>(async (request, { userId, params }) => {
  const { index } = await params;
  const tileIndex = Number(index);
  if (!Number.isInteger(tileIndex)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const cropId = typeof body?.cropId === "string" ? body.cropId : null;
  if (!cropId) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await plantTile(userId, tileIndex, cropId);
  return NextResponse.json(result);
});
