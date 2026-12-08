import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { expandGrid } from "@/lib/farm/actions";

export const POST = withAuth(async (_request, { userId }) => {
  const result = await expandGrid(userId);
  return NextResponse.json(result);
});
