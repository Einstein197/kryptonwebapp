import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { plantAllTiles } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const cropId = body?.cropId;
  const rawQuantity = body?.quantity;
  const quantity = rawQuantity === undefined || rawQuantity === null ? undefined : Number(rawQuantity);

  if (typeof cropId !== "string" || !cropId || (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 1))) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await plantAllTiles(userId, cropId, quantity);
  return NextResponse.json(result);
});
