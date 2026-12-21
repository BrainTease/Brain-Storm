import fs from 'node:fs';
import path from 'node:path';

describe('SDK usage guide', () => {
  const readme = fs.readFileSync(path.resolve(__dirname, '../README.md'), 'utf8');

  it('documents installation and client initialization', () => {
    expect(readme).toMatch(/npm install @brain-storm\/sdk/);
    expect(readme).toMatch(/new BrainStormClient\(/);
  });

  it('includes authentication, course, and progress usage flows', () => {
    expect(readme).toMatch(/client\.auth\.login/);
    expect(readme).toMatch(/client\.courses\.list/);
    expect(readme).toMatch(/client\.progress\.record/);
  });

  it('explains thrown API errors and status handling', () => {
    expect(readme).toMatch(/\*\*throws\*\* on any non-2xx response/);
    expect(readme).toMatch(/statusCode === 404/);
  });
});
