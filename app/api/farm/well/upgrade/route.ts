import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { upgradeWell } from "@/lib/farm/actions";

export const POST = withAuth(async (_request, { userId }) => {
  const result = await upgradeWell(userId);
  return NextResponse.json(result);
});
