#!/usr/bin/env node
"use strict";

// Git Bash / MSYS shells spawn Node with a lowercased Windows drive
// letter in `cwd` (e.g. "t:\..." instead of "T:\..."). That trips a
// known Vitest bug (vitest-dev/vitest#9507): Vitest's suite registry
// is keyed off the filesystem's properly-cased realpath, but the
// initial cwd is used as-is, so every test file fails with "Vitest
// failed to find the current suite" / "Cannot read properties of
// undefined (reading 'config')" - with zero tests ever running.
// Re-exec Vitest with the realpath-corrected cwd so `npm test` behaves
// the same regardless of which shell launched it.

const { realpathSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

let cwd = process.cwd();
if (process.platform === "win32") {
  cwd = realpathSync.native(cwd);
}

// vitest's "exports" map doesn't expose "./vitest.mjs" as a resolvable
// subpath, only its package.json and main entry - so locate the bin
// file relative to the package root instead of requiring it directly.
let vitestEntry = path.join(path.dirname(require.resolve("vitest/package.json")), "vitest.mjs");
// require.resolve() inherits this already-lowercased process's cwd
// casing, so the entry path itself needs the same correction - Vitest
// derives its root from the entry script's own path, not just `cwd`.
if (process.platform === "win32") {
  vitestEntry = realpathSync.native(vitestEntry);
}
const result = spawnSync(process.execPath, [vitestEntry, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
});

process.exit(result.status ?? 1);
