import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const guide = readFileSync(join(root, 'docs/contributing/setup.md'), 'utf8');

describe('developer setup and deployment documentation', () => {
  it('explains clean checkout setup and environment configuration', () => {
    expect(guide).toContain('fresh clone');
    expect(guide).toContain('.env.example');
    expect(guide).toContain('npm install');
  });

  it('documents the development services and deployment configurations', () => {
    expect(guide).toMatch(/docker compose|docker-compose/i);
    expect(existsSync(join(root, 'docker-compose.staging.yml'))).toBe(true);
    expect(existsSync(join(root, 'docker-compose.prod.yml'))).toBe(true);
    expect(guide).toContain('production');
  });
});

