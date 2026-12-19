/**
 * Secret hygiene guard (#1705).
 *
 * Ensures that only placeholder env templates are committed:
 *  - no real `.env` / `.env.<name>` file exists in the repo (only `*.example`), and
 *  - every secret-like key in the root `.env.example` holds a placeholder value.
 *
 * Literal credentials are caught by gitleaks in CI (see .gitleaks.toml); this test
 * keeps the env-template contract from regressing alongside it.
 */
import * as fs from 'fs';
import * as path from 'path';

const REPO_ROOT = path.resolve(__dirname, '../../../../..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage']);
const SECRET_KEY_PATTERN = /(SECRET|PASSWORD|TOKEN|PRIVATE|API_KEY|ACCESS_KEY)/;

function findEnvFiles(dir: string, depth = 0, out: string[] = []): string[] {
  if (depth > 4) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findEnvFiles(full, depth + 1, out);
    } else if (/^\.env(\..+)?$/.test(entry.name)) {
      out.push(path.relative(REPO_ROOT, full));
    }
  }
  return out;
}

function parseEnvFile(contents: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const raw of contents.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    entries.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
  }
  return entries;
}

describe('Secret hygiene: committed env files (#1705)', () => {
  const rootExample = path.join(REPO_ROOT, '.env.example');

  it('ships a root .env.example template', () => {
    expect(fs.existsSync(rootExample)).toBe(true);
  });

  it('contains no real .env file, only *.example templates', () => {
    const realEnvFiles = findEnvFiles(REPO_ROOT).filter((f) => !f.endsWith('.example'));
    expect(realEnvFiles).toEqual([]);
  });

  it('keeps every secret-like key in .env.example as a placeholder', () => {
    const entries = parseEnvFile(fs.readFileSync(rootExample, 'utf8'));
    const offenders = [...entries.entries()].filter(
      ([key, value]) =>
        SECRET_KEY_PATTERN.test(key) &&
        value !== '' &&
        !/your_|example|placeholder|<[^>]+>|changeme/i.test(value)
    );
    expect(offenders).toEqual([]);
  });
});
