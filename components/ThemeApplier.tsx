"use client";

import { useEffect } from "react";
import { useFarm } from "./useFarm";

/**
 * Applies the player's chosen Farm Theme as a data-theme attribute on
 * <html> - app/globals.css overrides the same @theme color variables
 * under [data-theme="..."] selectors, so every existing utility class
 * (bg-bg, bg-card, text-ink, ...) picks up the new palette without any
 * per-component change. Renders nothing; "classic_meadow" (the free
 * default) clears the attribute since it has no override block.
 */
export function ThemeApplier() {
  const { data } = useFarm();
  const themeId = data?.farm.themeId;

  useEffect(() => {
    if (!themeId || themeId === "classic_meadow") {
      document.documentElement.removeAttribute("data-theme");
      return;
    }
    document.documentElement.dataset.theme = themeId;
  }, [themeId]);

  return null;
}
