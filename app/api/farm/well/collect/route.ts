import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { collectWellWater } from "@/lib/farm/actions";

export const POST = withAuth(async (_request, { userId }) => {
  const result = await collectWellWater(userId);
  return NextResponse.json(result);
});
