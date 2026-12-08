import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    globals: false,
    // tests/component/** are Playwright component tests (real browser,
    // run via `npm run test:ct`), not Vitest specs - excluded here so the
    // two runners don't both try to claim the same *.spec.tsx files.
    exclude: ["**/node_modules/**", "tests/component/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: [
        "lib/telegram-auth.ts",
        "lib/session.ts",
        "lib/ad-history.ts",
        "lib/farm/tile-status.ts",
        "lib/farm/quality-roll.ts",
        "lib/farm/well.ts",
        "lib/farm/xp.ts",
        "lib/farm/actions.ts",
        "lib/farm/stars.ts",
        "app/api/telegram/webhook/route.ts",
      ],
      thresholds: {
        lines: 90,
        statements: 90,
        functions: 85,
        branches: 80,
      },
    },
  },
});
