import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { startFruitCraft } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ treeTypeId: string }> }>(async (_request, { userId, params }) => {
  const { treeTypeId } = await params;
  const result = await startFruitCraft(userId, treeTypeId);
  return NextResponse.json(result);
});
