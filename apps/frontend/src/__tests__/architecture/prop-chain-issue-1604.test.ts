import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const sourceRoot = path.resolve(__dirname, '../../components');
const sourceFiles = (directory: string): string[] =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(target);
    return /\.(tsx?|jsx?)$/.test(entry.name) && !entry.name.endsWith('.stories.tsx')
      ? [target]
      : [];
  });

describe('scoped state boundaries (#1604)', () => {
  it('does not pass the same state-shaped prop through more than three component layers', () => {
    const candidates = sourceFiles(sourceRoot);
    const chains: string[] = [];
    for (const file of candidates) {
      const content = fs.readFileSync(file, 'utf8');
      const counts = new Map<string, number>();
      for (const match of content.matchAll(
        /\b([a-z][A-Za-z0-9]*(?:State|Context|Data|Config))\s*=/g
      )) {
        counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
      }
      for (const [prop, count] of counts) {
        if (count > 3) chains.push(`${path.relative(sourceRoot, file)}:${prop} (${count})`);
      }
    }
    expect(chains, `Potential prop chains: ${chains.join(', ')}`).toEqual([]);
  });
});
