import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { sellCraftedProduct } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ animalTypeId: string }> }>(async (request, { userId, params }) => {
  const { animalTypeId } = await params;
  const body = await request.json().catch(() => ({}));
  const quantity = Number(body?.quantity);

  if (!Number.isInteger(quantity) || quantity < 1) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await sellCraftedProduct(userId, animalTypeId, quantity);
  return NextResponse.json(result);
});
