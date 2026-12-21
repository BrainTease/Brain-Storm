import * as fs from 'fs';
import * as path from 'path';

describe('Issue #1631 controller route audit', () => {
  const sourceRoot = path.resolve(__dirname, '..');

  it('discovers controller route declarations and verifies there are no duplicate method/path pairs', () => {
    const files: string[] = [];
    const walk = (directory: string): void => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const fullPath = path.join(directory, entry.name);
        if (entry.isDirectory()) walk(fullPath);
        else if (entry.name.endsWith('.controller.ts')) files.push(fullPath);
      }
    };
    walk(sourceRoot);

    const routes: string[] = [];
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      for (const match of source.matchAll(/@(Get|Post|Put|Patch|Delete)\(['"]([^'"]*)['"]\)/g)) {
        routes.push(`${match[1]} ${match[2]} (${path.relative(sourceRoot, file)})`);
      }
    }

    const routeKeys = routes.map((route) => route.replace(/ \([^)]*\)$/, ''));
    expect(files.length).toBeGreaterThan(0);
    expect(routes.length).toBeGreaterThan(0);
    expect(new Set(routeKeys).size).toBe(routeKeys.length);
  });
});
