import { readFileSync, readdirSync, statSync } from 'fs';
import { join, relative } from 'path';

const backendRoot = join(__dirname, '../..');
const sourceRoot = join(backendRoot, 'src');
const deprecatedPackages = ['request', 'moment', 'tslint', '@nestjs/bull'];

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const fullPath = join(directory, entry);
    return statSync(fullPath).isDirectory()
      ? sourceFiles(fullPath)
      : fullPath.endsWith('.ts') && !/\.(spec|test)\.ts$/.test(fullPath)
        ? [fullPath]
        : [];
  });
}

describe('backend dependency hygiene', () => {
  it('does not import deprecated packages from backend source', () => {
    const violations = sourceFiles(sourceRoot).flatMap((file) => {
      const contents = readFileSync(file, 'utf8');
      return deprecatedPackages
        .filter((packageName) => {
          const escaped = packageName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp(`(?:from\\s*|require\\s*\\()(['\"])${escaped}\\1`).test(contents);
        })
        .map((packageName) => `${relative(backendRoot, file)} imports ${packageName}`);
    });

    expect(violations).toEqual([]);
  });
});
