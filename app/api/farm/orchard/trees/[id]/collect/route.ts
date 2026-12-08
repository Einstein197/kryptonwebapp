import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { collectTree } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ id: string }> }>(async (_request, { userId, params }) => {
  const { id } = await params;
  const treeId = Number(id);
  if (!Number.isInteger(treeId)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await collectTree(userId, treeId);
  return NextResponse.json(result);
});
