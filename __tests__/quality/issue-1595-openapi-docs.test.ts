import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const entrypoint = readFileSync(join(root, 'apps/backend/src/main.ts'), 'utf8');
const guide = readFileSync(join(root, 'docs/api/README.md'), 'utf8');

describe('backend OpenAPI documentation', () => {
  it('exposes Swagger UI and supports exporting an OpenAPI document', () => {
    expect(entrypoint).toContain("SwaggerModule.setup('api/docs'");
    expect(entrypoint).toContain("'openapi.json'");
    expect(entrypoint).toContain("'--export-openapi'");
  });

  it('documents authentication and common error responses', () => {
    expect(guide).toMatch(/auth|authentication/i);
    expect(guide).toMatch(/error|errors/i);
  });
});
