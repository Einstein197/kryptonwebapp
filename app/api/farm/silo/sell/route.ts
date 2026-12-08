import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { sellCrops } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const cropId = typeof body?.cropId === "string" ? body.cropId : null;
  const quality = typeof body?.quality === "string" ? body.quality : null;
  const quantity = Number(body?.quantity);

  if (!cropId || !quality || !Number.isInteger(quantity) || quantity < 1) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await sellCrops(userId, cropId, quality, quantity);
  return NextResponse.json(result);
});
