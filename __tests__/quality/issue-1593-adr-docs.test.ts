import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const index = readFileSync(join(root, 'docs/adr/README.md'), 'utf8');

describe('architecture decision record documentation', () => {
  it.each([
    'ADR-001-stellar-soroban-over-ethereum.md',
    'ADR-002-nestjs-over-express.md',
    'ADR-003-nextjs-app-router.md',
    'ADR-012-monorepo-package-boundaries.md',
  ])('indexes an existing core architecture decision: %s', (file) => {
    expect(index).toContain(`./${file}`);
    expect(existsSync(join(root, 'docs/adr', file))).toBe(true);
  });

  it('provides a reusable ADR template with context and consequences', () => {
    const template = readFileSync(join(root, 'docs/adr/ADR-TEMPLATE.md'), 'utf8');
    expect(template).toMatch(/^## Context/m);
    expect(template).toMatch(/^## Decision/m);
    expect(template).toMatch(/^## Consequences/m);
  });
});
