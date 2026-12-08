"use client";

declare global {
  interface Window {
    showAdexora?: () => Promise<void>;
  }
}

export type AdexoraResult = { watched: true } | { watched: false; reason: "not_loaded" | "rejected" };

/**
 * Shows the single global Adexora rewarded ad (one placement for the whole
 * app - no block/ad-unit id, unlike AdsGram). Resolves `{ watched: true }`
 * only if the promise resolved, meaning the viewer watched to completion
 * per Adexora's own client-side signal.
 *
 * Unlike AdsGram, Adexora has no server-to-server completion postback, so
 * this resolution IS the only signal we get - the caller is responsible for
 * then confirming with our own backend (see /api/farm/ads/confirm) rather
 * than granting anything here.
 */
export async function showAdexoraReward(): Promise<AdexoraResult> {
  if (typeof window === "undefined" || typeof window.showAdexora !== "function") {
    console.log("[adexora] window.showAdexora is not a function - script not loaded or app not yet live");
    return { watched: false, reason: "not_loaded" };
  }

  console.log("[adexora] showAdexora() requested");
  try {
    await window.showAdexora();
    console.log("[adexora] showAdexora() resolved");
    return { watched: true };
  } catch (error) {
    console.log("[adexora] showAdexora() rejected", error);
    return { watched: false, reason: "rejected" };
  }
}
