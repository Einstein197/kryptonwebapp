# Setting up a real unit-testing suite in a Next.js + Supabase project

*A field guide written from a working production setup — what we picked, why, and the mistakes that cost us real debugging time. Hand this whole file to your AI assistant and ask it to replicate the setup in your own repo; it has enough detail (library versions, full config files, exact gotchas) to do that directly.*

## Context this guide assumes

- **Next.js (App Router) + React + TypeScript**, deployed on Vercel.
- A backend-as-a-service with a chainable query builder (we use **Supabase**, but the mocking pattern below applies to anything with a `.from(table).select().eq()...` shape — Firebase, PostgREST, etc.).
- No pre-existing test suite, and the classic "every new feature breaks something unrelated" pain that pure manual QA can't catch.

If your stack differs (different ORM, no Supabase, Pages Router, etc.), the core decisions — pick Vitest, separate pure logic from I/O, mock at the client boundary, reset module-level state per test — still apply; only the mock shape in section 5 needs adapting.

---

## 1. Why Vitest, not Jest

With Next.js 16 and React 19, `next/jest`'s fetch-based transform has friction that doesn't exist with Vitest. Vitest also:
- runs on Vite's transform pipeline, so it's fast and needs almost no config for TS/JSX,
- has a built-in `jsdom` environment option per-file or per-project,
- ships a first-class coverage provider (`@vitest/coverage-v8`).

If you're starting fresh, just pick Vitest. Don't port an existing Jest suite unless you have a specific reason to.

## 2. Libraries and exact versions that work together

```
"vitest": "^4.1.10"
"@vitest/coverage-v8": "^4.1.10"
"@vitejs/plugin-react": "^6.0.5"
"vite-tsconfig-paths": "^6.1.1"
"jsdom": "^30.0.1"
"@testing-library/react": "^16.3.2"
"@testing-library/dom": "^10.4.1"
"@testing-library/jest-dom": "^7.0.1"
"@testing-library/user-event": "^14.6.3"
```

`package.json` scripts:
```json
"test": "vitest run",
"test:watch": "vitest",
"test:coverage": "vitest run --coverage"
```

`test:coverage` is what you wire into CI — same command, so a coverage regression that passes locally can't silently differ in CI.

## 3. The config file — `vitest.config.mts`

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  test: {
    environment: "node",        // see section 4 — most tests don't need a DOM
    setupFiles: ["./tests/setup.ts"],
    globals: false,             // see section 6 — explicit imports, explicit cleanup
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: [
        // Only your highest-risk pure-logic files go here at first.
        // See section 8 — this is a deliberate, narrow gate, not "the whole repo".
        "lib/some-pure-engine.ts",
        "lib/some-pure-data.ts",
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
```

Key decisions explained:

- **`environment: "node"` as the default, not `"jsdom"`.** jsdom is noticeably slower and most of a typical backend-heavy test suite (pure logic, stores, mocked server actions) needs no DOM at all. Only component tests need it — see next section.
- **`tsconfigPaths()`** so `@/lib/foo`-style path aliases resolve in tests exactly like they do in the app, with zero extra alias config duplicated in two places.
- **Coverage `include` is a short, explicit list**, not a glob over the whole repo. Start with the 3-6 files where a bug would actually hurt (payment math, game/scoring logic, anything with hand-rolled randomness or date math) and gate *those* at 90%+. Trying to gate 100% of the repo from day one produces a suite nobody trusts or maintains.

## 4. The jsdom-per-file gotcha (Vitest 4 specific)

Older Vitest (v3) had `environmentMatchGlobs`: a config option to say "everything under `components/**` runs in jsdom, everything else runs in node" from one central place. **It was removed in Vitest 4.** The replacement is `test.projects` — a bigger restructure (separate project configs, each re-declaring plugins/setupFiles/coverage) that's usually not worth it just to split one directory.

What we do instead: every component test file gets a docblock as its literal first line:

```ts
// @vitest-environment jsdom
```

Every other test file doesn't need one — `"node"` from the config is already correct. If you forget the docblock on a component test, it fails loudly on the very first `render()` call with `ReferenceError: document is not defined` — annoying, but at least it's not a silent wrong-environment bug.

## 5. Global test setup — `tests/setup.ts`

Loaded once via `setupFiles` in the config above. Five jobs, each solving a real failure we hit:

```ts
import "@testing-library/jest-dom/vitest";
import { vi, afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// (1) Explicit cleanup — see section 6 for why this is required with globals:false.
afterEach(() => cleanup());

// (2) Some packages (e.g. Next's "server-only") throw when imported outside
// their expected runtime. Stub them globally so server-side modules load
// fine under plain Vitest instead of erroring on import.
vi.mock("server-only", () => ({}));

// (3) Build-time-only transforms (e.g. next/font/local, next/font/google)
// aren't real runtime modules — the framework's own build step rewrites the
// call into generated CSS + a className. Calling them directly under Vite/
// Vitest throws "default is not a function". Stub with a fake shape that's
// never actually asserted on, just needs to exist so components render.
vi.mock("next/font/local", () => ({
  default: () => ({ className: "font-test-stub", style: {}, variable: "--font-test-stub" }),
}));

// (4) jsdom doesn't implement window.matchMedia. Any component using a
// dark-mode / system-theme hook will throw "matchMedia is not a function"
// on mount without this. Guarded so it's a no-op outside jsdom.
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;
}

// (5) jsdom also doesn't implement ResizeObserver. Any chart/responsive-
// container library that uses one will crash the whole render tree without
// this stub.
if (typeof window !== "undefined" && !window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}
```

Treat this file as a living list: the pattern is "a real test crashed on a missing browser API or a framework-specific import quirk → stub it once here → never debug that class of failure again."

## 6. Why `globals: false` and what it costs you

We keep `globals: false` in the config (importing `describe`/`it`/`expect` explicitly per file) so tests read consistently with the rest of the codebase's import style, instead of relying on ambient globals.

**The cost:** `@testing-library/react`'s automatic per-test DOM cleanup only self-registers when it detects a *true global* `afterEach`. With `globals: false`, that auto-detection never fires. Without fixing this, a component rendered in one test **leaks into the next `render()` call in the same file** — and it doesn't fail where the bug actually is. It surfaces as a confusing "Found multiple elements with role X" error in a *later, unrelated* test.

Fix: call `cleanup()` from `@testing-library/react` inside an explicit `afterEach` in your setup file (item (1) above). Do this exactly once, centrally — never re-add a per-file `afterEach(cleanup)` in an individual test file; it's redundant and, worse, it hides the real fix if it's ever accidentally removed from the setup file.

## 7. File convention

Colocate test files next to the source file under test: `lib/foo.ts` → `lib/foo.test.ts`, `components/widget.tsx` → `components/widget.test.tsx`. **Not** a mirrored `__tests__/` tree. This keeps a file and its test moving/renaming together, and makes "does this file have a test?" a one-glance question in the file tree.

## 8. What to test first — a priority order that actually catches bugs

Don't try to cover everything at once. In order of leverage:

### 8a. Pure, RNG-injectable logic (highest priority, do this first)

If you have any "engine"-style module — game scoring, pricing, matchmaking, anything with randomness or probability — make sure it takes an **injectable RNG function** (`type Rng = () => number`, defaulting to `Math.random`) instead of calling `Math.random()` directly inside the function body. This is the single highest-leverage change you can make for testability: it lets a test pass a fixed fake RNG and get fully deterministic, reproducible output.

This category deserves its own coverage gate (see the `thresholds` in section 3) because **this exact kind of code is where real production incidents happen** — specifically: hand-rolled seeded-random generators (a custom LCG, a growing counter/timestamp used as a seed) that work fine for weeks, then infinite-loop or produce garbage once the seed value grows past `Number.MAX_SAFE_INTEGER` or overflows its expected range. This is entirely unit-testable (just pass a seed near the overflow boundary and assert it still terminates / still produces a valid value) and entirely preventable — it's worth specifically writing a regression test for "extreme/future input" anywhere you have a growing seed, counter, or timestamp feeding a PRNG.

### 8b. Module-level singleton stores

If you're managing client state without Redux/Zustand (plain modules with module-scope mutable variables + a listener set, e.g. via `useSyncExternalStore`), the tricky part is that **state leaks between tests** because the module is only evaluated once per process by default.

Fix: in every test (or a `beforeEach`), do:
```ts
vi.resetModules();
const { someStoreFunction } = await import("./the-store");
```
This forces a fresh module instance per test. There's usually no exported getter for the raw internal state (only a React hook, which needs a real render to call) — assert through the store's own read-only helper functions instead, exactly like a real consumer component would.

### 8c. Server-side / DB-touching code

Mock your database client's constructor function, not the database itself — there's no integration-test database in most of these setups, and there doesn't need to be. Focus tests on:
- validation branches,
- the *exact delta* actually applied (not just "it didn't throw"),
- idempotency guards (calling the action twice doesn't double-apply an effect).

See section 5 for a full reusable mock-builder for a Supabase-style chainable query client.

### 8d. API routes

Call the exported route handler functions (`GET`/`POST`/etc.) directly with a real `Request`/`NextRequest` object — **no actual HTTP server needed.** Mock whatever lower-level module the route delegates to. If you have several routes that share one auth guard (e.g. a bearer-token check for cron-triggered endpoints), test the guard once in isolation, then in each route's own test just assert the "401 without auth" case plus the happy-path delegation — don't re-derive the auth logic in every route's test file.

### 8e. Components (lowest priority, do this last)

Mock every data-fetching function a component imports, **even ones only reachable from inside a click handler**, not just ones called synchronously on mount. It's cheap to add the mock, and it's exactly what protects you the day someone refactors a fetch from a click handler into a `useEffect` — without the mock already in place, that refactor turns a previously-safe test into one that throws on a real network/DB call inside jsdom.

---

## 9. A reusable mock for a Supabase-style (or any chainable-builder) client

This single helper drove the overwhelming majority of our server-side test coverage. The trick: every call site in a typical codebase follows the same shape — `client.from(table).select(...).eq(...).single()` (or `.insert()`, `.update()`, `.upsert()`, `.maybeSingle()`, or just a plain `await` with no terminal method) — so **every chain method can just return the same builder object**, and the builder itself is "thenable" (awaitable at any point in the chain, exactly like the real client).

```ts
import { vi } from "vitest";

export interface MockResponse<T = unknown> {
  data: T | null;
  error: unknown | null;
  count?: number | null;
}

type ResponseConfig = MockResponse | MockResponse[];

export function makeDbMock(
  tableResponses: Record<string, ResponseConfig>,
  rpcResponses: Record<string, ResponseConfig> = {}
) {
  const callCounts: Record<string, number> = {};
  const rpcCallCounts: Record<string, number> = {};

  function nextResponse(table: string): MockResponse {
    const config = tableResponses[table] ?? { data: null, error: null };
    if (!Array.isArray(config)) return config;
    const i = callCounts[table] ?? 0;
    callCounts[table] = i + 1;
    return config[Math.min(i, config.length - 1)]; // last entry repeats once exhausted
  }

  function nextRpcResponse(fn: string): MockResponse {
    const config = rpcResponses[fn] ?? { data: null, error: null };
    if (!Array.isArray(config)) return config;
    const i = rpcCallCounts[fn] ?? 0;
    rpcCallCounts[fn] = i + 1;
    return config[Math.min(i, config.length - 1)];
  }

  function chain(table: string) {
    const response = nextResponse(table);
    const builder: Record<string, unknown> = {};
    const methods = [
      "select", "insert", "update", "delete", "upsert",
      "eq", "neq", "in", "not", "or", "is", "gte", "lte", "gt", "lt",
      "order", "limit", "range",
    ];
    for (const m of methods) builder[m] = vi.fn(() => builder);
    builder.single = vi.fn(() => Promise.resolve(response));
    builder.maybeSingle = vi.fn(() => Promise.resolve(response));
    // Makes `await client.from(table)....` resolve correctly even when the
    // chain doesn't end in .single()/.maybeSingle() — e.g. a plain
    // `.update(x).eq("id", y)` awaited directly.
    builder.then = (resolve: (v: MockResponse) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(response).then(resolve, reject);
    return builder;
  }

  return {
    from: vi.fn((table: string) => chain(table)),
    rpc: vi.fn((fn: string) => Promise.resolve(nextRpcResponse(fn))),
    callCounts,
  };
}
```

**Usage pattern:**
```ts
vi.mock("@/lib/db/service", () => ({
  createServiceClient: () => makeDbMock({
    users: { data: { id: "u1", balance: 100 }, error: null },
    // array form: first call returns "not found", second call (the insert
    // that follows) returns the created row
    orders: [
      { data: null, error: { message: "not found" } },
      { data: { id: "o1" }, error: null },
    ],
  }),
}));
```

If your backend isn't Supabase, the same shape (a chainable object where every method returns itself, and the final link is a thenable resolving to a canned `{data, error}`) adapts to almost any fluent query builder.

## 10. Mistakes that cost real time — read this before you start

1. **`vi.mock()` does not intercept a literal `require(...)` call.** If any of your dependencies (or your own code) loads a module via CommonJS `require(...)` instead of an ES `import`, it bypasses Vitest's module graph entirely — `vi.mock("that-package", ...)` silently has *no effect*. We confirmed this empirically: the real (unmocked) code ran and threw on a fake test input, while the mock we'd written was never called. If you hit a test where a mock seems to be "ignored," grep for a `require(...)` of that exact package before assuming you wrote the mock wrong. Sometimes the honest fix is to accept that one code path (e.g. a third-party signing library loaded this way) just can't be fully unit-tested, and stop your test at the guard clauses *before* that call instead of chasing the mock further.

2. **Never hardcode a future date in a test fixture.** A fixture like `"2026-08-01"` used to validate "must be a future date" logic will start failing the moment that date is no longer in the future — and it will fail mysteriously, long after the test was written, with no obvious connection to the real change that triggered CI. Compute test dates relative to `Date.now()` (e.g. `new Date(Date.now() + 30 * 86400_000)` for "30 days from now") instead.

3. **Coverage threshold scope matters more than coverage percentage.** A 90% threshold over your entire repo either never gets reached (so it's ignored) or gets reached by writing shallow, low-value tests just to hit the number. A 90% threshold over the 5-6 files where a silent bug is genuinely expensive (payment math, scoring, anything with hand-rolled randomness) is enforced, trusted, and actually catches regressions.

4. **`window.matchMedia` and `ResizeObserver` are the two jsdom gaps you'll hit almost immediately** if you use any theme-switching library or any charting library. Stub both centrally (section 5) rather than rediscovering the same crash in five different component test files.

5. **A module that throws on import outside its expected runtime** (Next's `server-only` is the common one, but any framework-specific guard package behaves the same way) needs a **global** stub in your setup file. Don't re-mock it per test file — that's both repetitive and a trap: the first person who forgets gets a confusing import-time crash instead of a clear mock-related test failure.

6. **Component tests should mock every data-fetching function a component imports — including ones only reached from a click handler**, not just ones invoked on mount. This is cheap insurance against a future refactor silently turning a safe test into a flaky or crashing one.

7. **Treat the pure-logic/RNG-injectable layer as non-negotiable.** Everything else on this list is "saves you debugging time." This one is "prevents the bug from reaching production in the first place" — it is the only category here that's gated on a hard coverage threshold for a reason: it's where the highest-blast-radius, hardest-to-notice-in-review bugs (overflow, off-by-one in probability math, non-deterministic "it worked on my machine") actually live.

---

## Suggested rollout order (don't try to do all of this in one PR)

1. Install the libraries (section 2), add `vitest.config.mts` and `tests/setup.ts` (sections 3 and 5).
2. Pick your single highest-risk pure-logic module. Make sure it takes an injectable RNG if it uses randomness. Write its test file first. Get this one file to ~90%+ coverage and wire the `coverage.include`/`thresholds` gate around just this file.
3. Add tests for any module-singleton stores (section 8b).
4. Add tests for server actions / API routes that touch your database, using the mock pattern in section 9.
5. Only then start on component tests (section 8e) — they're the most expensive to write and maintain, and the least likely to catch the kind of subtle logic bug that actually ships to production.
6. Wire `npm run test:coverage` into CI once step 2's gate is green, so the threshold can never silently regress again.
