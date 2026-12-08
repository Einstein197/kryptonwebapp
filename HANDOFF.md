# Krypton — project handoff for an AI picking this up fresh

This file is written for whichever AI assistant takes over development of
this repo after an ownership transfer. It explains what the project is,
how it's built, what's already been learned the hard way, and where things
stood when the previous owner handed it off. Read this before touching
code. It does not replace reading the actual files it points to — it's a
map, not a copy.

## 1. What this is

**Krypton** is a Telegram Mini App farming game. Players open it inside
Telegram, get auto-logged-in via Telegram's own identity, and manage a
small farm in the fictional town of "Kryptonville": plant/water/harvest
crops, raise animals, craft goods, trade on a player market, fulfill
timed "export contracts," complete daily challenges and milestones, climb
a Battle Pass track, and fight other players (or AI bot farms) in a PVP
mode with its own rating/tier ladder. Monetization is Telegram Stars
(real in-app currency) for cosmetic/convenience purchases, plus
rewarded-ad placements ("watch an ad to instantly finish this" etc.).

There is also a public, unauthenticated Wiki at `/wiki`
(`app/wiki/page.tsx`) that documents every mechanic and number for
players — **this must be kept in sync with every gameplay change** (see
§7).

## 2. Stack

- **Next.js (App Router)** + React + TypeScript, deployed on **Vercel**
  (auto-deploys from `origin master` on GitHub — there's no separate
  staging environment or CI gate before deploy; the verify gate in §6 is
  the only thing standing between a commit and production).
- **Supabase** (hosted Postgres) as the only datastore. **Not using
  Supabase Auth or Supabase Storage at all** — see §4.
- **Tailwind v4** for styling.
- **Vitest** for unit tests, **Playwright** (component test mode) exists
  too (`npm run test:ct`) but the bulk of coverage is Vitest unit tests
  around `lib/farm/*.ts`.
- Telegram Bot API for the bot side (webhook, Stars invoices) — see
  `lib/telegram-bot-api.ts`, `app/api/telegram/webhook/route.ts`.

## 3. Repo map

```
app/
  (app)/                 - the authenticated game UI (one folder per tab)
    page.tsx             - Farm (home tab - tiles/crops/well/silo)
    barn/                - Animals
    craft/               - Animal-product crafting + Feed Mill
    challenges/          - Daily challenges + milestones
    export/              - Export Contracts (timed crop-delivery contracts)
    pvp/                 - PVP: map/attack, + pvp/upgrades, pvp/history, pvp/leaderboard
    market/              - Player-to-player market
    leaderboard/         - Farm-level (xp/coins) leaderboard
    battlepass/          - Battle Pass track
    history/, purchases/, profile/ - account-facing pages
    layout.tsx           - wraps all of the above with BottomNav + AuthGate
  api/                   - one route per server action, almost all wrapped in withAuth
  wiki/page.tsx           - PUBLIC player-facing reference, keep in sync (§7)
  layout.tsx              - root layout: Telegram WebApp script, ad network scripts, RichAds passive scripts
lib/
  farm/                  - the core game logic, almost entirely pure functions + thin RPC wrappers
    actions.ts            - most gameplay mutations (plant/water/harvest/feed/craft/...)
    state.ts               - assembles the full farm-state payload the client reads
    pvp-state.ts, pvp.ts    - PVP state/leaderboard/combat math
    catalog.ts              - static game-config lookups (crop/animal/tree/etc. types)
    types.ts                - shared TS types mirroring DB rows / API payloads
    constants.ts            - feature flags and tunable constants (e.g. STARS_BOOSTS_VISIBLE)
    xp.ts, quality-roll.ts, tile-status.ts, well.ts, market.ts, stars.ts, ads.ts, export-leaderboard.ts, export-flavor.ts
  auth.ts                 - withAuth() route wrapper (session check, error logging)
  session.ts              - HMAC session cookie (NOT Supabase Auth, see §4)
  telegram-auth.ts         - verifies Telegram WebApp initData
  supabase/service.ts      - the ONE Supabase client factory (service_role key, bypasses RLS)
  ads-config.ts            - ad reward-type enum + per-user ad-viewing block list
  adexora-client.ts        - current rewarded-ad network client (see §8)
  town/                    - pure flavor text (news ticker, lottery numbers, fake stock tickers) - no gameplay logic reads this
components/
  farm/, pvp/, ui/        - presentational components per area
  WatchAdButton.tsx        - the rewarded-ad flow UI
  BuyWithStarsButton.tsx   - Telegram Stars purchase UI (gated by STARS_BOOSTS_VISIBLE, see §8)
supabase/migrations/      - the ENTIRE schema, as 59+ sequential .sql files - this IS the schema, nothing is defined elsewhere
scripts/
  run-vitest.js            - wrapper required to run vitest (see §6 - do not call vitest directly)
  migrate/                 - one-time DB migration-to-new-owner package (schema.sql + data dump + import scripts) - not part of the app itself
```

## 4. Auth model — important, don't assume Supabase Auth

This app does **not** use `auth.users`, Supabase Auth sessions, RLS-based
per-user access, or Supabase Storage. Every table lives in `public`, RLS
is enabled on all of them but with **no policies for `anon`/`authenticated`
at all** — it's a deny-all layer that does nothing functionally, because:

1. The client authenticates via **Telegram's own WebApp `initData`**,
   verified server-side in `lib/telegram-auth.ts` (HMAC against the bot
   token).
2. On success, the server issues its own signed session cookie
   (`lib/session.ts`, HMAC with `SESSION_SECRET`, 30-day expiry).
3. Every API route is wrapped in `withAuth()` (`lib/auth.ts`), which
   checks that cookie and injects `userId`.
4. All DB access goes through `createServiceClient()`
   (`lib/supabase/service.ts`), which uses the **service_role key** and
   therefore bypasses RLS entirely. Authorization is enforced in
   application code (every query is scoped to the authenticated
   `userId`), not by Postgres.

**Implication for a fresh Supabase project:** you don't need to configure
Supabase Auth, redirect URLs, or any identity provider at all. You only
need `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (plus the
publishable/anon key, which is imported by `lib/supabase/service.ts` but
effectively unused for privileged access — nothing client-side ever
queries Supabase directly).

## 5. Database — migrations are the schema, follow the conventions

- `supabase/migrations/*.sql`, applied **in filename order**
  (`YYYYMMDDHHMMSS_description.sql`). There is no ORM, no schema file
  elsewhere — these files ARE the source of truth. **Never edit an old
  migration** — always add a new one, even for a one-line fix (see the
  git log for the pattern: lots of small `fix_*` migrations).
- Business logic lives in **Postgres functions** (`create or replace
  function ...`), called from TypeScript via `supabase.rpc(...)`. Most of
  `lib/farm/actions.ts` is thin wrappers around these RPCs. This means a
  lot of the actual gameplay logic (balance checks, cooldowns, atomic
  coin/xp updates) lives in SQL, not TypeScript.
- **Two recurring Postgres gotchas that have bitten this project multiple
  times in production — check for both in every new/changed migration:**
  1. **Ambiguous column references.** A `plpgsql` function with `returns
     table (...)` implicitly declares each output column name as a
     variable in scope for the whole function body. If the body also has
     a bare reference to a real column with the same name (very common in
     `update ... set coins = coins - x`), Postgres throws `42702: column
     reference is ambiguous` **at runtime, not at CREATE FUNCTION time** —
     this has broken `sell_crops`, `sell_crafted_product`,
     `collect_product_craft`, `collect_animal`, `sell_fruit`,
     `claim_battle_pass_tier`, and `buy_pvp_upgrade` in production.
     **Always table/alias-qualify every column reference**
     (`public.farm_states.coins`, not bare `coins`).
  2. **`pg_safeupdate` is enabled on this Supabase project.** It rejects
     any `UPDATE`/`DELETE` with no `WHERE` clause, even inside a
     `plpgsql` function body, with error `21000`. A blanket `delete from
     public.pvp_bots;` once took down the entire PVP map for every player
     for hours before being traced. If you genuinely want "every row,"
     write `where true` explicitly.
- **Unit tests do not catch either of the above.** `lib/farm/*.test.ts`
  mocks the Supabase RPC call itself (`dbMock.current.rpc(...)` returns a
  canned response) — tests only verify the TypeScript call-site wrapper,
  never the actual SQL function body. There is no integration test suite
  against a real Postgres instance. **Manually re-read any new/changed SQL
  function body for both gotchas above before shipping** — a green
  `npm run test:coverage` proves nothing about SQL correctness.

## 6. The verify gate — run this before every commit

```
npx tsc --noEmit
npx eslint .
node scripts/run-vitest.js run --coverage   # NOT bare `vitest` - see below
rm -rf .next && npx next build
```

`scripts/run-vitest.js` exists to work around a Windows drive-letter
casing bug in bare `vitest` — always go through it, both for `run
--coverage` and for watch mode (`test:watch`).

Any change to a game mechanic/number (crop/animal stats, costs, xp curve,
a new tab, etc.) needs: (1) updated/new unit tests for the relevant
`lib/farm/*.ts` pure logic, and (2) a matching update to `app/wiki/page.tsx`
(§7). This is enforced only by convention/review, not by CI — nobody
blocks the build if you skip it, so don't skip it.

## 7. The Wiki (`/wiki`)

Public, unauthenticated, linked from the Profile tab. It's the actual
player-facing numbers reference (crop costs/timers, animal stats, PVP
tiers, etc.) — every mechanic/number change must update the matching
section here, in the same commit as the code change. It's easy for this
to silently drift (it has before — e.g. a stale "Found under More → PVP"
line after PVP moved to the main bottom nav), so when in doubt, grep the
Wiki for the feature you're touching before assuming it's fine.

## 8. Monetization history — read before touching ads or Stars

### Rewarded ads: AdsGram → Adexora (current), RichAds rejected

The "watch an ad for a reward" mechanic (revive a dead tile, refill
water, instant-finish, earn coins, double-claim a reward) went through
three networks:

1. **AdsGram** (original) — real server-to-server reward verification: a
   secret-authenticated GET callback from AdsGram's own servers confirmed
   completion before the reward was granted. Documented in
   `adsgram-and-locale-integration.md` §3 — **that section is now
   historical**, not what's running. AdsGram repeatedly refused to
   approve this app, so it was fully replaced.
2. **Adexora** (current) — integrated via `lib/adexora-client.ts` +
   `app/api/farm/ads/confirm/route.ts`. Adexora's public integration has
   **no server-to-server completion signal at all** — just one global
   `window.showAdexora()` promise. The client's own `.then()`/`.catch()`
   is the sole source of truth for "ad watched," which is a real,
   deliberately-accepted trust downgrade from AdsGram (a motivated player
   could fake completion via devtools). Accepted because this game only
   gates coins/boosts, never real money. If a stronger network becomes
   available later, re-apply the evaluation checklist below before
   switching again.
3. **RichAds** — evaluated as a second alternative, rejected. Their
   self-serve onboarding only wires up **passive/automatic** ad formats
   (push, interstitial, banner) with no on-demand trigger and no
   completion signal. Their actual "Rewarded Ads" product (the
   AdsGram-equivalent) is explicitly gated behind contacting a manager /
   `hello@richads.com`, not self-serve. Their passive scripts are present
   in `app/layout.tsx` anyway (separate, unrelated ad product, still
   active) but the rewarded-ad swap never happened.

**Before integrating any future ad network for this mechanic**, confirm
up front, from the vendor's own docs/support (not marketing pages): (a) a
true on-demand trigger API exists, distinct from passive display formats,
and (b) a concrete completion signal exists — ideally server-to-server,
not just a client promise.

### Telegram Stars

`BuyWithStarsButton.tsx` and the "buy coins with Stars" modal are
currently **hidden everywhere except the Battle Pass page**, via
`STARS_BOOSTS_VISIBLE = false` in `lib/farm/constants.ts` — a single flag,
not a deletion (flip back to `true` to restore). Battle Pass's own Stars
purchase flow is architecturally separate and unaffected by this flag.

## 9. PVP system specifics

- Players have a tier (Bronze → ... , see `pvp_tiers`) based on
  `pvp_rating`. You can only attack your own tier or higher, never lower.
- Besides real players, there are 20 **bot farms** (`pvp_bots`) that get
  re-rolled once per UTC day via `refresh_pvp_bots_if_due()`, called
  lazily at the top of `/api/pvp/map`. This function is deliberately
  **best-effort**: `refreshPvpBotsIfDue()` in `lib/farm/pvp-state.ts`
  swallows and logs its own errors instead of throwing, because a stale
  bot rotation for one extra day is harmless but an exception here must
  never block the PVP map read itself (this is exactly how the
  `pg_safeupdate` incident in §5 took down the whole PVP tab).
- There's an unresolved, low-severity oddity from the previous owner's
  time: a `pvp_battle_log_exactly_one_defender` constraint-violation error
  recurred in `server_error_log` with an identical frozen timestamp across
  real requests spanning hours, on a route that provably never touches
  `pvp_battle_log`. It was never root-caused (suspected
  caching/connection-pooling artifact, not a code bug) — only mitigated by
  making the bot-refresh best-effort as above. If it resurfaces, don't
  assume it's a fresh bug; check `server_error_log` timestamps/content
  first.
- PVP ranking (`/pvp/leaderboard`, `getPvpLeaderboard()` in
  `lib/farm/pvp-state.ts`) lists top 50 by rating; bot farms never appear
  in it, only real players.

## 10. Where the deeper reference docs are (and their current status)

| File | Covers | Status |
|---|---|---|
| `telegram-mini-app-auth.md` | Full Telegram initData verify/session flow, ported from an earlier project | Accurate, still the live pattern |
| `MINIAPP_AUTH_AND_DESIGN_SYSTEM.md` | Login + visual design system, ported from another project ("SQS") | Mostly accurate; a portability reference, not Krypton-specific history |
| `adsgram-and-locale-integration.md` | Auto-login, auto-locale, **and AdsGram integration** | Locale/login sections still relevant; **§3 (AdsGram) is obsolete — current network is Adexora, see §8 above** |
| `unit-testing-setup-guide.md` | How the Vitest + mocked-Supabase test setup was built | Accurate, written to be handed to an AI directly |
| `CLAUDE.md` | The project's standing dev conventions (verify gate, Wiki rule) | Authoritative — read it, it's short |

`adsgram-integration-guide.md` exists in the repo but is gitignored (not
meant to travel with the codebase) — safe to ignore/delete, it's a stale
personal reference from the AdsGram era.

## 11. Open items as of the handoff

- Adexora's own dashboard had the app's ad placement in **"Pending"**
  review status as of the last check before handoff — rewarded ads may
  not actually serve until that clears.
- RichAds rewarded ads: an email was sent to `hello@richads.com` asking
  about enabling the real rewarded-ad product; no reply had arrived as of
  handoff. Passive RichAds placements are live and unrelated.
- No other in-flight work or half-finished features at handoff time — the
  last deployed feature was the PVP ranking leaderboard.
