import fs from 'node:fs';
import path from 'node:path';

import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';

const FRONTEND_SRC = path.resolve(process.cwd(), 'src');
const PRODUCTION_DIRS = ['components', 'hooks'];

function filesIn(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return filesIn(fullPath);
    return /\.(tsx?|mts|cts)$/.test(entry.name) ? [fullPath] : [];
  });
}

function explicitAnyLines(file: string): number[] {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );
  const lines: number[] = [];
  const visit = (node: ts.Node) => {
    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      lines.push(source.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

describe('frontend component and hook types (#1605)', () => {
  it('contains no explicit any annotations in production components or hooks', () => {
    const files = PRODUCTION_DIRS.flatMap((dir) => filesIn(path.join(FRONTEND_SRC, dir)));
    const violations = files.flatMap((file) =>
      explicitAnyLines(file).map((line) => `${path.relative(FRONTEND_SRC, file)}:${line}`)
    );

    expect(violations).toEqual([]);
  });
});
