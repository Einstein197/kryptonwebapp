import "server-only";
import { createServiceClient } from "../supabase/service";
import type { SupplierPayoutEntry, TopSupplierEntry } from "./types";

const MAX_NAME_LENGTH = 30;
const TOP_SUPPLIERS_LIMIT = 5;

function truncateName(name: string): string {
  return name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1)}…` : name;
}

// Postgres's current_date / current_date - 1 run in UTC (no session
// timezone override anywhere in this project), so "yesterday" here is
// computed the same way to line up with close_export_daily_leaderboard_if_due.
function utcDateString(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

async function namesByUserId(supabase: ReturnType<typeof createServiceClient>, userIds: string[]) {
  const { data: users, error } = await supabase
    .from("users")
    .select("id, first_name, telegram_username")
    .in("id", userIds.length > 0 ? userIds : ["00000000-0000-0000-0000-000000000000"]);
  if (error) throw error;
  return new Map(users.map((user) => [user.id, user]));
}

/**
 * Live, unpaid ranking for the current UTC day - grouping has to happen in
 * SQL (get_top_suppliers_today) since Supabase's JS client can't group by.
 */
export async function getTopSuppliersToday(userId: string): Promise<TopSupplierEntry[]> {
  const supabase = createServiceClient();
  const { data: rows, error } = await supabase.rpc("get_top_suppliers_today");
  if (error) throw error;

  const userById = await namesByUserId(supabase, rows.map((row) => row.user_id));
  return rows.map((row, index) => {
    const user = userById.get(row.user_id);
    return {
      rank: index + 1,
      firstName: truncateName(user?.first_name || "Farmer"),
      username: user?.telegram_username ? truncateName(user.telegram_username) : null,
      quantity: row.quantity,
      isMe: row.user_id === userId,
    };
  });
}

/** Already-paid-out top 5 from the UTC day that just ended. */
export async function getYesterdaysSupplierWinners(userId: string): Promise<SupplierPayoutEntry[]> {
  const supabase = createServiceClient();
  const { data: payouts, error } = await supabase
    .from("export_daily_leaderboard_payouts")
    .select("rank, user_id, quantity, coins, xp")
    .eq("reward_day", utcDateString(1))
    .order("rank")
    .limit(TOP_SUPPLIERS_LIMIT);
  if (error) throw error;

  const userById = await namesByUserId(supabase, payouts.map((payout) => payout.user_id));
  return payouts.map((payout) => {
    const user = userById.get(payout.user_id);
    return {
      rank: payout.rank,
      firstName: truncateName(user?.first_name || "Farmer"),
      username: user?.telegram_username ? truncateName(user.telegram_username) : null,
      quantity: payout.quantity,
      coins: payout.coins,
      xp: payout.xp,
      isMe: payout.user_id === userId,
    };
  });
}

/**
 * Lazily pays out the previous UTC day's top 5 suppliers, same idiom as
 * get_current_export_order's expired-order rollover - the first
 * /api/farm/state read after the day boundary passes does it, for everyone.
 */
export async function closeExportDailyLeaderboardIfDue(): Promise<void> {
  const supabase = createServiceClient();
  const { error } = await supabase.rpc("close_export_daily_leaderboard_if_due");
  if (error) throw error;
}
