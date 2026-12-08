import "server-only";
import { createServiceClient } from "./supabase/service";

// Supabase/PostgREST errors are plain objects (not Error instances), so
// `err instanceof Error` is false for them and `String(err)` collapses to
// "[object Object]" - extract .message from either shape.
export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const message = (err as Record<string, unknown>).message;
    if (typeof message === "string") return message;
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function errorDetails(err: unknown): Record<string, unknown> | null {
  if (!err || typeof err !== "object") return null;
  try {
    return JSON.parse(JSON.stringify(err));
  } catch {
    return null;
  }
}

/**
 * Best-effort: logging a failure must never itself throw and mask the
 * original error, so every failure here is swallowed.
 */
export async function logServerError(route: string, err: unknown, userId: string | null): Promise<void> {
  try {
    const supabase = createServiceClient();
    await supabase.from("server_error_log").insert({
      route,
      user_id: userId,
      message: errorMessage(err),
      details: errorDetails(err),
    });
  } catch {
    // swallow
  }
}
