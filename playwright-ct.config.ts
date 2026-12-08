import { defineConfig, devices } from "@playwright/experimental-ct-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

// Component-level browser tests - real layout/CSS in a real Chromium, not
// jsdom (which never actually runs layout, so it can't tell "fixed inset-0"
// from any other class name). Separate from the Vitest suite on purpose:
// different runtime, different question ("does this render correctly
// under a real viewport resize", not "is this pure function correct").
export default defineConfig({
  testDir: "./tests/component",
  snapshotDir: "./tests/component/__snapshots__",
  timeout: 10_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    trace: "on-first-retry",
    ctPort: 3100,
    ctViteConfig: {
      plugins: [tailwindcss(), tsconfigPaths()],
    },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
