import "server-only";
import crypto from "node:crypto";

const MAX_AUTH_AGE_SEC = 24 * 60 * 60; // reject initData captured/replayed after 24h

export interface TelegramInitDataUser {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

export type VerifyTelegramInitDataResult =
  | { ok: true; user: TelegramInitDataUser }
  | { ok: false };

/**
 * Validates Telegram Mini App initData per
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * Fails closed: any missing/malformed/expired/mismatched input returns ok:false.
 */
export function verifyTelegramInitData(
  initData: string | null | undefined,
  botToken: string | undefined
): VerifyTelegramInitDataResult {
  if (!botToken || !initData) return { ok: false };

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return { ok: false };
  params.delete("hash");

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || Date.now() / 1000 - authDate > MAX_AUTH_AGE_SEC) {
    return { ok: false };
  }

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const computed = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  let a: Buffer;
  let b: Buffer;
  try {
    a = Buffer.from(hash, "hex");
    b = Buffer.from(computed, "hex");
  } catch {
    return { ok: false };
  }
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false };
  }

  let user: unknown;
  try {
    user = JSON.parse(params.get("user") ?? "null");
  } catch {
    return { ok: false };
  }
  if (
    typeof user !== "object" ||
    user === null ||
    typeof (user as { id?: unknown }).id !== "number"
  ) {
    return { ok: false };
  }

  return { ok: true, user: user as TelegramInitDataUser };
}
