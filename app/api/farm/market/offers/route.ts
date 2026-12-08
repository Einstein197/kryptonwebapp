import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { createMarketOffer, type MarketItemInput } from "@/lib/farm/actions";

const VALID_KINDS = ["crop", "animal_product", "crafted_product", "feed", "coins", "water", "fruit", "crafted_fruit_product"];
const SCALAR_KINDS = ["coins", "water"];

function parseItem(raw: unknown): MarketItemInput | null {
  if (!raw || typeof raw !== "object") return null;
  const { kind, itemId, quality, quantity } = raw as Record<string, unknown>;
  if (typeof kind !== "string" || !VALID_KINDS.includes(kind)) return null;
  if (!SCALAR_KINDS.includes(kind) && typeof itemId !== "string") return null;
  if (!Number.isInteger(quantity) || (quantity as number) < 1) return null;
  return {
    kind,
    itemId: SCALAR_KINDS.includes(kind) ? null : (itemId as string),
    quality: typeof quality === "string" ? quality : null,
    quantity: quantity as number,
  };
}

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const give = parseItem(body?.give);
  const want = parseItem(body?.want);

  if (!give || !want) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await createMarketOffer(userId, give, want);
  return NextResponse.json(result);
});
