import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getAdHistory } from "@/lib/ad-history";

export const GET = withAuth(async (_request, { userId }) => {
  const history = await getAdHistory(userId);
  return NextResponse.json({ history });
});
