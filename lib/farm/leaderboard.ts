import "server-only";
import { createServiceClient } from "../supabase/service";
import type { LeaderboardEntry } from "./types";

// Ranked by xp (and therefore level, which is a deterministic function of
// xp) rather than coins: coins are meant to be spent, so a coin ranking
// would reward hoarding instead of actual progress. xp only ever goes up.
const LEADERBOARD_SIZE = 50;
const MAX_NAME_LENGTH = 30;

function truncateName(name: string): string {
  return name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1)}…` : name;
}

export async function getFarmLeaderboard(
  userId: string
): Promise<{ entries: LeaderboardEntry[]; myRank: number | null }> {
  const supabase = createServiceClient();

  const { data: topFarms, error } = await supabase
    .from("farm_states")
    .select("user_id, level, xp")
    .order("xp", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(LEADERBOARD_SIZE);
  if (error) throw error;

  const userIds = topFarms.map((farm) => farm.user_id);
  const { data: users, error: usersError } = await supabase
    .from("users")
    .select("id, first_name, telegram_username")
    .in("id", userIds.length > 0 ? userIds : ["00000000-0000-0000-0000-000000000000"]);
  if (usersError) throw usersError;

  const userById = new Map(users.map((user) => [user.id, user]));
  const entries: LeaderboardEntry[] = topFarms.map((farm, index) => {
    const user = userById.get(farm.user_id);
    return {
      rank: index + 1,
      firstName: truncateName(user?.first_name || "Farmer"),
      username: user?.telegram_username ? truncateName(user.telegram_username) : null,
      level: farm.level,
      xp: farm.xp,
      isMe: farm.user_id === userId,
    };
  });

  if (entries.some((entry) => entry.isMe)) {
    return { entries, myRank: null };
  }

  const { data: myFarm, error: myFarmError } = await supabase
    .from("farm_states")
    .select("xp")
    .eq("user_id", userId)
    .maybeSingle();
  if (myFarmError) throw myFarmError;
  if (!myFarm) return { entries, myRank: null };

  const { count, error: countError } = await supabase
    .from("farm_states")
    .select("user_id", { count: "exact", head: true })
    .gt("xp", myFarm.xp);
  if (countError) throw countError;

  return { entries, myRank: (count ?? 0) + 1 };
}
