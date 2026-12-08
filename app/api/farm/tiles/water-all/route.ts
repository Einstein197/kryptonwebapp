import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { waterAllTiles } from "@/lib/farm/actions";

export const POST = withAuth(async (_request, { userId }) => {
  const result = await waterAllTiles(userId);
  return NextResponse.json(result);
});
