#!/usr/bin/env node
/**
 * Per-package coverage gate and uncovered-file report (issue #1687).
 *
 * Reads the `coverage-summary.json` (Istanbul json-summary format, produced by
 * both Vitest and Jest) for every workspace that has one, checks the package
 * totals against its target, and lists the files that fall short so the gap is
 * visible without opening the HTML report.
 *
 * Usage:
 *   node scripts/coverage-report.mjs                 # all packages with a report
 *   node scripts/coverage-report.mjs frontend backend # only the named packages
 *   node scripts/coverage-report.mjs --all            # list every file, not just the gaps
 *   node scripts/coverage-report.mjs --strict         # missing reports are failures
 *
 * Exit codes:
 *   0 - every checked package meets its target
 *   1 - a package is below target (or a report is missing under --strict)
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Per-package targets. Keep in sync with the coverageThreshold / thresholds
 * blocks in each workspace's Jest or Vitest config.
 */
const PACKAGES = {
  frontend: { report: 'apps/frontend/coverage/coverage-summary.json', lines: 85, statements: 85, functions: 85, branches: 80 },
  backend: { report: 'apps/backend/coverage/coverage-summary.json', lines: 85, statements: 85, functions: 85, branches: 80 },
  sdk: { report: 'packages/sdk/coverage/coverage-summary.json', lines: 85, statements: 85, functions: 85, branches: 80 },
  types: { report: 'packages/types/coverage/coverage-summary.json', lines: 85, statements: 85, functions: 85, branches: 80 },
  api: { report: 'packages/api/coverage/coverage-summary.json', lines: 85, statements: 85, functions: 85, branches: 80 },
  mobile: { report: 'packages/mobile/coverage/coverage-summary.json', lines: 85, statements: 85, functions: 85, branches: 80 },
};

const METRICS = ['lines', 'statements', 'functions', 'branches'];

const args = process.argv.slice(2);
const showAll = args.includes('--all');
const strict = args.includes('--strict');
const requested = args.filter((a) => !a.startsWith('--'));

const unknown = requested.filter((name) => !PACKAGES[name]);
if (unknown.length) {
  console.error(`Unknown package(s): ${unknown.join(', ')}. Known: ${Object.keys(PACKAGES).join(', ')}`);
  process.exit(1);
}

const targets = requested.length ? requested : Object.keys(PACKAGES);
let failed = false;

for (const name of targets) {
  const cfg = PACKAGES[name];
  const reportPath = resolve(ROOT, cfg.report);

  console.log(`\n== ${name} (${cfg.report})`);

  if (!existsSync(reportPath)) {
    console.log(`   no coverage report found. Run the package's coverage script first.`);
    if (strict) failed = true;
    continue;
  }

  const summary = JSON.parse(readFileSync(reportPath, 'utf8'));
  const total = summary.total;

  let packageFailed = false;
  for (const metric of METRICS) {
    const pct = total[metric].pct;
    const target = cfg[metric];
    const ok = pct >= target;
    if (!ok) packageFailed = true;
    console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${metric.padEnd(10)} ${String(pct).padStart(6)}%  (target ${target}%)`);
  }

  // Files below target on lines, sorted worst first. Metrics that are not
  // reported (e.g. 0 total) are skipped so they do not show up as gaps.
  const files = Object.entries(summary)
    .filter(([key]) => key !== 'total')
    .map(([key, data]) => ({
      file: relative(ROOT, key),
      pct: Object.fromEntries(METRICS.map((m) => [m, data[m].pct])),
    }));

  const gaps = files
    .filter((f) => METRICS.some((m) => f.pct[m] < cfg[m]))
    .sort((a, b) => a.pct.lines - b.pct.lines);

  const listed = showAll ? files.sort((a, b) => a.pct.lines - b.pct.lines) : gaps;

  if (listed.length) {
    console.log(`\n   ${showAll ? 'All files' : `Uncovered files (${gaps.length} below target)`}:`);
    console.log(`   ${'lines'.padStart(7)} ${'stmts'.padStart(7)} ${'funcs'.padStart(7)} ${'branch'.padStart(7)}  file`);
    for (const f of listed) {
      console.log(
        `   ${String(f.pct.lines).padStart(7)} ${String(f.pct.statements).padStart(7)} ${String(f.pct.functions).padStart(7)} ${String(f.pct.branches).padStart(7)}  ${f.file}`
      );
    }
  } else {
    console.log('\n   No files below target.');
  }

  if (packageFailed) failed = true;
}

console.log(failed ? '\nCoverage check FAILED.' : '\nCoverage check passed.');
process.exit(failed ? 1 : 0);
