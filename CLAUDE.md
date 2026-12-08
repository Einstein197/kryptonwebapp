# Project conventions

## Every change to game mechanics/numbers must also update:

1. **Tests** — run `npm run test:coverage` (via `node scripts/run-vitest.js`, not bare `vitest`, due to a Windows drive-letter casing bug) before committing. Add/update unit tests for any new or changed `lib/farm/*.ts` pure logic or action wrapper.
2. **The in-app Wiki** (`app/wiki/page.tsx`) — a public, unauthenticated player-facing reference at `/wiki`, linked from Profile. Whenever a change affects a number, mechanic, or feature a player would care about (crop/animal stats, costs, the xp curve, new tabs like Challenges, etc.), update the relevant section so the Wiki never goes stale.

Then follow the existing verify gate before every commit: `npx tsc --noEmit`, `npx eslint .`, `npm run test:coverage`, `rm -rf .next && npx next build`.
