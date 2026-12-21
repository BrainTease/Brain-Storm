import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const projectRoot = path.resolve(__dirname, '../../..');
const eslintConfig = fs.readFileSync(path.resolve(projectRoot, '../../.eslintrc.js'), 'utf8');

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(filePath);
    return /\.(?:ts|tsx|js|jsx)$/.test(entry.name) && !/\.(?:test|spec)\./.test(entry.name)
      ? [filePath]
      : [];
  });
}

describe('frontend console policy - issue #1623', () => {
  it('configures no-console as an error while allowing warning and error output', () => {
    expect(eslintConfig).toMatch(
      /['"]no-console['"]:\s*\['error',\s*\{\s*allow:\s*\['warn',\s*'error'\]/
    );
  });

  it('contains no console.log calls in frontend production source', () => {
    const frontendSource = path.resolve(projectRoot, 'src');
    const violations = sourceFiles(frontendSource).flatMap((filePath) => {
      const source = fs.readFileSync(filePath, 'utf8');
      return /\bconsole\s*\.\s*log\s*\(/.test(source)
        ? [path.relative(frontendSource, filePath)]
        : [];
    });

    expect(violations).toEqual([]);
  });
});
