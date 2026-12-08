import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getVerifiedUserId } from "./session";
import { errorMessage, logServerError } from "./error-log";

type RouteHandler<Ctx> = (request: NextRequest, context: Ctx & { userId: string }) => Promise<Response>;

// Deliberately NOT middleware.js: middleware runs on the Edge runtime by
// default, which has no TCP socket, so a Postgres/Supabase client can't
// connect from there. Keep the session check inside the Route Handler.
export function withAuth<Ctx = { params: Promise<Record<string, string>> }>(
  handler: RouteHandler<Ctx>
) {
  return async (request: NextRequest, context: Ctx) => {
    const userId = getVerifiedUserId(request);
    if (userId == null) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    try {
      return await handler(request, { ...context, userId });
    } catch (err) {
      const message = errorMessage(err);
      await logServerError(request.nextUrl.pathname, err, userId);
      return NextResponse.json({ ok: false, error: "server_error", reason: "server_error", message }, { status: 500 });
    }
  };
}
