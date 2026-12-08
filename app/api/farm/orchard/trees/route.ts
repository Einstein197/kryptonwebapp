import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { buyTree } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const slotIndex = Number(body?.slotIndex);
  const treeTypeId = typeof body?.treeTypeId === "string" ? body.treeTypeId : null;

  if (!Number.isInteger(slotIndex) || slotIndex < 0 || !treeTypeId) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await buyTree(userId, slotIndex, treeTypeId);
  return NextResponse.json(result);
});
