import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { setFarmTheme } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const themeId = body?.themeId;

  if (typeof themeId !== "string" || !themeId) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await setFarmTheme(userId, themeId);
  return NextResponse.json(result);
});
