import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getUserById } from "@/lib/users";

export const GET = withAuth(async (_request, { userId }) => {
  const user = await getUserById(userId);
  if (!user) {
    return NextResponse.json({ error: "user_not_found" }, { status: 404 });
  }

  return NextResponse.json({
    user: {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      username: user.telegram_username,
      photoUrl: user.photo_url,
      balanceSats: user.balance_sats,
    },
  });
});
