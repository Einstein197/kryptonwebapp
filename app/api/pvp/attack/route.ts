import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { attackPvpTarget } from "@/lib/farm/pvp-state";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const defenderUserId = typeof body?.defenderUserId === "string" ? body.defenderUserId : null;
  const defenderBotId = Number.isInteger(body?.defenderBotId) ? (body.defenderBotId as number) : null;

  if ((defenderUserId === null) === (defenderBotId === null)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await attackPvpTarget(userId, { defenderUserId, defenderBotId });
  return NextResponse.json(result);
});
