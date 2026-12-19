/**
 * Guard for #1708 (see docs/adr/ADR-012-monorepo-package-boundaries.md).
 *
 * `packages/mobile` (reusable React Native library) and `packages/mobile-app`
 * (Expo application) are intentionally separate. These tests keep them that way:
 * both are registered workspaces, the dependency edge is one-way, and the
 * library never pulls in the app's source.
 */
import * as fs from 'fs';
import * as path from 'path';

const REPO_ROOT = path.resolve(__dirname, '../../../../..');

function readJson<T>(relative: string): T {
  return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, relative), 'utf8')) as T;
}

interface PackageJson {
  name: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

describe('mobile and mobile-app packages (#1708, ADR-012)', () => {
  const rootPkg = readJson<{ workspaces: string[] }>('package.json');
  const mobile = readJson<PackageJson>('packages/mobile/package.json');
  const mobileApp = readJson<PackageJson>('packages/mobile-app/package.json');

  it('registers both packages as root workspaces', () => {
    expect(rootPkg.workspaces).toEqual(
      expect.arrayContaining(['packages/mobile', 'packages/mobile-app'])
    );
  });

  it('keeps the package names the ADR documents', () => {
    expect(mobile.name).toBe('@brain-storm/mobile');
    expect(mobileApp.name).toBe('@brain-storm/mobile-app');
  });

  it('depends one way: mobile-app consumes mobile', () => {
    expect(mobileApp.dependencies?.['@brain-storm/mobile']).toBeDefined();
  });

  it('never depends on mobile-app (no cycle)', () => {
    const allMobileDeps = {
      ...mobile.dependencies,
      ...mobile.devDependencies,
      ...mobile.peerDependencies,
    };
    expect(Object.keys(allMobileDeps)).not.toContain('@brain-storm/mobile-app');
  });

  it('keeps Expo app code out of the library package', () => {
    const libSrc = path.join(REPO_ROOT, 'packages/mobile/src');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
      );
    const offenders = walk(libSrc).filter((file) => {
      if (!/\.(ts|tsx)$/.test(file)) return false;
      return /from\s+['"]@brain-storm\/mobile-app/.test(fs.readFileSync(file, 'utf8'));
    });
    expect(offenders).toEqual([]);
  });
});
