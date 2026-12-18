import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const reference = readFileSync(join(root, 'docs/contract-interfaces.md'), 'utf8');

describe('smart contract interface reference', () => {
  it('covers each contract crate and documents public interface concepts', () => {
    const crates = readdirSync(join(root, 'contracts'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsCargoManifest(entry.name))
      .map((entry) => entry.name)
      .filter((name) => name !== 'integration');

    for (const crate of crates) {
      expect(reference.toLowerCase()).toContain(crate.replaceAll('_', ' ').toLowerCase());
    }
    expect(reference).toMatch(/function|method/i);
    expect(reference).toMatch(/event/i);
    expect(reference).toMatch(/error/i);
    expect(reference).toMatch(/upgrade|auth/i);
  });
});

function existsCargoManifest(crate: string): boolean {
  try {
    readFileSync(join(root, 'contracts', crate, 'Cargo.toml'));
    return true;
  } catch {
    return false;
  }
}
