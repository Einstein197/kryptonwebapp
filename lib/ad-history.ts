import "server-only";
import { createServiceClient } from "./supabase/service";

export interface AdHistoryEntry {
  id: number;
  rewardSats: number;
  viewedAt: string;
}

/** Legacy ad-faucet history (166 migrated users) - frozen, no new rows. */
export async function getAdHistory(userId: string, limit = 50): Promise<AdHistoryEntry[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("ad_views")
    .select("id, reward_sats, viewed_at")
    .eq("user_id", userId)
    .order("viewed_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    rewardSats: row.reward_sats,
    viewedAt: row.viewed_at,
  }));
}
