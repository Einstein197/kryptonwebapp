import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { sellCraftedFruitProduct } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ treeTypeId: string }> }>(async (request, { userId, params }) => {
  const { treeTypeId } = await params;
  const body = await request.json().catch(() => ({}));
  const quantity = Number(body?.quantity);

  if (!Number.isInteger(quantity) || quantity < 1) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await sellCraftedFruitProduct(userId, treeTypeId, quantity);
  return NextResponse.json(result);
});
