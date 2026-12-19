/**
 * Guard for #1706: each exported interface/type alias name must be declared once
 * inside packages/types, so consumers have a single canonical definition.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..');

function listSourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(full);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [full] : [];
  });
}

describe('packages/types canonical declarations', () => {
  it('declares each exported interface/type name only once', () => {
    const declarations = new Map<string, string[]>();
    const pattern = /^export (?:interface|type) ([A-Za-z_][A-Za-z0-9_]*)\b/gm;
    for (const file of listSourceFiles(SRC)) {
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(pattern)) {
        const name = match[1] as string;
        declarations.set(name, [...(declarations.get(name) ?? []), path.relative(SRC, file)]);
      }
    }
    const duplicates = [...declarations.entries()].filter(([, files]) => files.length > 1);
    expect(duplicates).toEqual([]);
  });
});
