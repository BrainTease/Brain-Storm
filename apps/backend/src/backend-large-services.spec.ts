import * as fs from 'fs';
import * as path from 'path';

const SOURCE_ROOT = path.resolve(__dirname);
const SERVICE_LIMIT = 400;

function serviceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return serviceFiles(file);
    return entry.name.endsWith('.service.ts') ? [file] : [];
  });
}

describe('Issue #1628 - large backend services remain covered for decomposition', () => {
  const largeServices = serviceFiles(SOURCE_ROOT)
    .map((file) => ({ file, source: fs.readFileSync(file, 'utf8') }))
    .filter(({ source }) => source.split('\n').length > SERVICE_LIMIT);

  it('identifies the current services above the 400-line threshold', () => {
    expect(largeServices.map(({ file }) => path.basename(file))).toEqual(
      expect.arrayContaining(['auth.service.ts', 'search.service.ts', 'seed.service.ts'])
    );
  });

  it.each(['auth.service.ts', 'search.service.ts', 'seed.service.ts'])(
    '%s remains registered as an injectable provider',
    (filename) => {
      const service = largeServices.find(({ file }) => path.basename(file) === filename);
      expect(service).toBeDefined();
      expect(service?.source).toMatch(/@Injectable\(\)\s+export class/);
    }
  );

  it('has service-specific unit tests for each large provider', () => {
    for (const filename of ['auth.service.ts', 'search.service.ts', 'seed.service.ts']) {
      const directory = path.dirname(path.join(SOURCE_ROOT, filename));
      const unitTest = filename.replace('.ts', '.spec.ts');
      expect(fs.existsSync(path.join(directory, unitTest))).toBe(true);
    }
  });

  it.each([
    ['auth.service.ts', 'auth.module.ts', 'AuthService'],
    ['search.service.ts', 'search.module.ts', 'SearchService'],
    ['seed.service.ts', 'database.module.ts', 'SeedService'],
  ])('%s stays registered in its Nest module', (serviceFile, moduleFile, className) => {
    const modulePath = path.resolve(SOURCE_ROOT, path.dirname(serviceFile), moduleFile);
    const moduleSource = fs.readFileSync(modulePath, 'utf8');
    expect(moduleSource).toContain(className);
    expect(moduleSource).toMatch(new RegExp(`providers:[\\s\\S]*?\\b${className}\\b`));
  });
});
