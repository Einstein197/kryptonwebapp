import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { craftFeed } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const feedTypeId = typeof body?.feedTypeId === "string" ? body.feedTypeId : null;
  const quantity = Number(body?.quantity);

  if (!feedTypeId || !Number.isInteger(quantity) || quantity < 1) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await craftFeed(userId, feedTypeId, quantity);
  return NextResponse.json(result);
});
