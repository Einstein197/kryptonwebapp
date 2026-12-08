import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { upgradeWellStorage } from "@/lib/farm/actions";

export const POST = withAuth(async (_request, { userId }) => {
  const result = await upgradeWellStorage(userId);
  return NextResponse.json(result);
});
