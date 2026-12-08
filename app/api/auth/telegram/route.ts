import { NextResponse } from "next/server";
import { verifyTelegramInitData } from "@/lib/telegram-auth";
import { findOrCreateUserByTelegramId } from "@/lib/users";
import { setSessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const initData = typeof body?.initData === "string" ? body.initData : null;

  const verified = verifyTelegramInitData(initData, process.env.TELEGRAM_BOT_TOKEN);
  if (!verified.ok) {
    return NextResponse.json({ error: "invalid_init_data" }, { status: 401 });
  }

  const user = await findOrCreateUserByTelegramId(verified.user);

  const response = NextResponse.json({
    registered: true,
    user: {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      username: user.telegram_username,
      photoUrl: user.photo_url,
      balanceSats: user.balance_sats,
    },
  });
  return setSessionCookie(response, user.id);
}
