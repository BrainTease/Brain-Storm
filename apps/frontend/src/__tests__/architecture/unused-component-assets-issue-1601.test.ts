import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const sourceRoot = path.resolve(__dirname, '../../components');
const extensions = new Set(['.ts', '.tsx', '.js', '.jsx']);
const collect = (directory: string): string[] =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory()
      ? collect(target)
      : extensions.has(path.extname(target))
        ? [target]
        : [];
  });

describe('component and asset references (#1601)', () => {
  it('keeps component modules referenced by an import or barrel export', () => {
    const files = collect(sourceRoot);
    const source = files.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
    const orphaned = files.filter((file) => {
      if (path.basename(file) === 'index.ts' || path.basename(file) === 'index.tsx') return false;
      const relative = path
        .relative(sourceRoot, file)
        .replace(/\\/g, '/')
        .replace(/\.(tsx?|jsx?)$/, '');
      const basename = path.basename(relative);
      return basename.endsWith('.stories') ||
        basename.endsWith('.test') ||
        basename.endsWith('.spec')
        ? false
        : !source.includes(relative) && !source.includes(basename);
    });
    expect(orphaned.map((file) => path.relative(sourceRoot, file))).toEqual([]);
  });

  it('does not leave empty component directories behind', () => {
    const emptyDirectories: string[] = [];
    const visit = (directory: string) => {
      const entries = fs.readdirSync(directory, { withFileTypes: true });
      entries
        .filter((entry) => entry.isDirectory())
        .forEach((entry) => visit(path.join(directory, entry.name)));
      if (directory !== sourceRoot && entries.length === 0)
        emptyDirectories.push(path.relative(sourceRoot, directory));
    };
    visit(sourceRoot);
    expect(emptyDirectories).toEqual([]);
  });
});
