// Shared between client and server code - no "use client", no server-only import.

export type AdRewardType = "revive_tile" | "refill_water" | "instant_finish" | "earn_coins" | "double_claim_reward";

export function isAdConfigured(): boolean {
  return !!process.env.NEXT_PUBLIC_ADEXORA_APP_ID;
}

export function isAdRewardType(value: string | null): value is AdRewardType {
  return (
    value === "revive_tile" ||
    value === "refill_water" ||
    value === "instant_finish" ||
    value === "earn_coins" ||
    value === "double_claim_reward"
  );
}

// This account's own Telegram is linked to this app, so their internal
// users.id is excluded from watching any ad placement - a publisher viewing
// their own ads looks like self-traffic/fraud to an ad network and risks
// the whole account.
const BLOCKED_AD_VIEWER_USER_IDS = ["bf3490b5-2376-4d86-b523-a6424efbfa81"];

export function isAdViewingBlockedForUser(userId: string | null | undefined): boolean {
  return !!userId && BLOCKED_AD_VIEWER_USER_IDS.includes(userId);
}
