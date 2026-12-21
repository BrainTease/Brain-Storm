/**
 * #1697 — Load test critical endpoints with k6
 *
 * Static checks that the k6 script covers login, course list and enrollment,
 * sets p95 targets, saves results, and that the documented targets match the script.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const script = readFileSync(join(root, 'scripts/load-tests/critical-endpoints.js'), 'utf8');
const doc = readFileSync(join(root, 'docs/performance/critical-endpoints-load-test.md'), 'utf8');

function scriptP95Targets(): Record<string, number> {
  const block = script.match(/P95_TARGETS_MS = \{([^}]*)\}/);
  if (!block) throw new Error('P95_TARGETS_MS not found in critical-endpoints.js');
  const targets: Record<string, number> = {};
  for (const m of block[1].matchAll(/(\w+):\s*(\d+)/g)) {
    targets[m[1]] = Number(m[2]);
  }
  return targets;
}

function docP95Targets(): Record<string, number> {
  const targets: Record<string, number> = {};
  const rows = doc.matchAll(/^\| (login|course list|enrollment)\s*\|[^|]*\|\s*(\d+) ms/gm);
  for (const m of rows) {
    const key = m[1] === 'course list' ? 'courses' : m[1];
    targets[key] = Number(m[2]);
  }
  return targets;
}

describe('Critical endpoints k6 load test (#1697)', () => {
  it('scripts the login, course list and enrollment flow', () => {
    expect(script).toContain('/auth/login');
    expect(script).toContain('/courses');
    expect(script).toContain('/enrollments');
    expect(script).toMatch(/endpoint: 'login'/);
    expect(script).toMatch(/endpoint: 'courses'/);
    expect(script).toMatch(/endpoint: 'enrollment'/);
  });

  it('sets a p95 threshold for each endpoint', () => {
    for (const endpoint of ['login', 'courses', 'enrollment']) {
      expect(script).toContain(`http_req_duration{endpoint:${endpoint}}`);
    }
    expect(script).toMatch(/p\(95\)</);
  });

  it('keeps the documented p95 targets in sync with the script', () => {
    const fromScript = scriptP95Targets();
    expect(Object.keys(fromScript).sort()).toEqual(['courses', 'enrollment', 'login']);
    expect(docP95Targets()).toEqual(fromScript);
  });

  it('saves run results as markdown and JSON via handleSummary', () => {
    expect(script).toMatch(/export function handleSummary/);
    expect(script).toContain('critical-endpoints.md');
    expect(script).toContain('critical-endpoints-summary.json');
  });
});
