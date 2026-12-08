import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { harvestAllTiles } from "@/lib/farm/actions";

export const POST = withAuth(async (_request, { userId }) => {
  const result = await harvestAllTiles(userId);
  return NextResponse.json(result);
});
