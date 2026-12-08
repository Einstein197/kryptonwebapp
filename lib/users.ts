import "server-only";
import { createServiceClient } from "./supabase/service";
import type { TelegramInitDataUser } from "./telegram-auth";
import type { Database } from "./supabase/types";

export type UserRow = Database["public"]["Tables"]["users"]["Row"];

const MAX_NAME_LENGTH = 60;

function truncate(value: string | undefined | null): string | null {
  if (!value) return null;
  return value.slice(0, MAX_NAME_LENGTH);
}

/**
 * Finds the user by telegram_id (the only stable identity Telegram gives
 * us), creating it on first login and refreshing profile fields that can
 * change (name, @username, language, premium, photo) on every login.
 *
 * Uses a single atomic upsert on the telegram_id unique constraint rather
 * than select-then-insert/update: two logins landing at the same instant
 * (e.g. the Mini App re-opened twice quickly) would otherwise both see "no
 * row" and race to insert, and the loser would fail on the unique
 * constraint instead of just updating.
 */
export async function findOrCreateUserByTelegramId(
  telegramUser: TelegramInitDataUser
): Promise<UserRow> {
  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from("users")
    .upsert(
      {
        telegram_id: telegramUser.id,
        telegram_username: truncate(telegramUser.username),
        first_name: truncate(telegramUser.first_name) ?? "",
        last_name: truncate(telegramUser.last_name),
        language_code: telegramUser.language_code ?? null,
        is_premium: telegramUser.is_premium ?? false,
        photo_url: telegramUser.photo_url ?? null,
        last_login_at: new Date().toISOString(),
      },
      { onConflict: "telegram_id" }
    )
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getUserById(userId: string): Promise<UserRow | null> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("users").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data;
}
