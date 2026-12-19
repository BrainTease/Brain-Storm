#!/usr/bin/env node
/**
 * check-circular-deps.mjs — circular dependency gate (issue #1709).
 *
 * Runs madge over every app/package source tree and fails when a cycle is
 * found that is NOT recorded in scripts/circular-deps-baseline.json. Existing
 * cycles are grandfathered so the gate can land without a big-bang refactor;
 * removing a cycle means deleting its baseline entry, and any new cycle fails CI.
 *
 * Usage:
 *   node scripts/check-circular-deps.mjs            # check against baseline
 *   node scripts/check-circular-deps.mjs --update   # rewrite baseline
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const baselinePath = join(root, 'scripts', 'circular-deps-baseline.json');
const TARGETS = [
  'apps/frontend/src',
  'apps/backend/src',
  'packages/api/src',
  'packages/app/src',
  'packages/mobile/src',
  'packages/mobile-app/src',
  'packages/sdk/src',
  'packages/types/src',
  'packages/utils/src',
];
const EXCLUDE = '(\\.test\\.|\\.spec\\.|__tests__|\\.d\\.ts$|node_modules|/dist/|/build/)';

/** Rotate a cycle so it starts at its lexicographically smallest file. */
function canonical(cycle) {
  const nodes = cycle.slice(0, -1);
  let best = 0;
  for (let i = 1; i < nodes.length; i++) if (nodes[i] < nodes[best]) best = i;
  return [...nodes.slice(best), ...nodes.slice(0, best)].join(' > ');
}

function findCycles() {
  const found = new Set();
  for (const target of TARGETS) {
    if (!existsSync(join(root, target))) continue;
    let out;
    try {
      out = execFileSync(
        join(root, 'node_modules', '.bin', 'madge'),
        ['--circular', '--json', '--extensions', 'ts,tsx', '--exclude', EXCLUDE, target],
        { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
      );
    } catch (err) {
      out = err.stdout ?? '[]';
    }
    for (const cycle of JSON.parse(out || '[]')) found.add(canonical(cycle));
  }
  return [...found].sort();
}

const cycles = findCycles();

if (process.argv.includes('--update')) {
  writeFileSync(baselinePath, JSON.stringify({ cycles }, null, 2) + '\n');
  console.log(`Wrote ${cycles.length} cycle(s) to ${baselinePath}`);
  process.exit(0);
}

const baseline = new Set(
  existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')).cycles : [],
);
const fresh = cycles.filter((c) => !baseline.has(c));
const resolved = [...baseline].filter((c) => !cycles.includes(c));

console.log(`Found ${cycles.length} cycle(s); ${baseline.size} grandfathered in baseline.`);
if (resolved.length) {
  console.log(`Resolved since baseline (remove with --update):\n  ${resolved.join('\n  ')}`);
}
if (fresh.length) {
  console.error(`ERROR: ${fresh.length} new circular dependency(ies):`);
  for (const c of fresh) console.error(`  ${c}`);
  process.exit(1);
}
console.log('No new circular dependencies.');
