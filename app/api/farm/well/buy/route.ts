import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { buyWater } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const quantity = Number(body?.quantity);

  if (!Number.isInteger(quantity) || quantity < 1) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await buyWater(userId, quantity);
  return NextResponse.json(result);
});
