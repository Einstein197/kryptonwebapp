import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { sellFruit } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const treeTypeId = typeof body?.treeTypeId === "string" ? body.treeTypeId : null;
  const quantity = Number(body?.quantity);

  if (!treeTypeId || !Number.isInteger(quantity) || quantity < 1) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await sellFruit(userId, treeTypeId, quantity);
  return NextResponse.json(result);
});
