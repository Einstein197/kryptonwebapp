import { describe, it, expect, afterEach } from "vitest";
import { isAdConfigured, isAdRewardType, isAdViewingBlockedForUser } from "./ads-config";

describe("ads-config", () => {
  const original = process.env.NEXT_PUBLIC_ADEXORA_APP_ID;

  afterEach(() => {
    process.env.NEXT_PUBLIC_ADEXORA_APP_ID = original;
  });

  it("reports configured when the app id env var is set", () => {
    process.env.NEXT_PUBLIC_ADEXORA_APP_ID = "2230";
    expect(isAdConfigured()).toBe(true);
  });

  it("reports unconfigured when the env var is unset", () => {
    delete process.env.NEXT_PUBLIC_ADEXORA_APP_ID;
    expect(isAdConfigured()).toBe(false);
  });

  it("validates reward type strings", () => {
    expect(isAdRewardType("revive_tile")).toBe(true);
    expect(isAdRewardType("refill_water")).toBe(true);
    expect(isAdRewardType("instant_finish")).toBe(true);
    expect(isAdRewardType("earn_coins")).toBe(true);
    expect(isAdRewardType("double_claim_reward")).toBe(true);
    expect(isAdRewardType("watch_ad")).toBe(false);
    expect(isAdRewardType("something_else")).toBe(false);
    expect(isAdRewardType(null)).toBe(false);
  });

  it("blocks the publisher account's own user id from watching ads", () => {
    expect(isAdViewingBlockedForUser("bf3490b5-2376-4d86-b523-a6424efbfa81")).toBe(true);
  });

  it("does not block any other user id (or a missing one)", () => {
    expect(isAdViewingBlockedForUser("some-other-user-id")).toBe(false);
    expect(isAdViewingBlockedForUser(null)).toBe(false);
    expect(isAdViewingBlockedForUser(undefined)).toBe(false);
  });
});
