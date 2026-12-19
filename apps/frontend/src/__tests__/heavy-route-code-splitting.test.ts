import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = path.resolve(process.cwd(), 'src');

function source(file: string): string {
  return fs.readFileSync(path.join(SRC, file), 'utf8');
}

describe('heavy feature code splitting (#1608)', () => {
  it('loads analytics charts through next/dynamic', () => {
    const page = source('app/instructor/dashboard/page.tsx');
    const imports = source('components/analytics/index.ts');
    expect(page).toContain("import dynamic from 'next/dynamic'");
    expect(page).toMatch(/dynamic\([\s\S]*import\(['"]@\/components\/instructor\/CourseAnalytics/);
    expect(imports).toContain('ProgressOverTimeChart');
  });

  it('loads rich text editors on demand', () => {
    const modal = source('components/forum/CreateThreadModal.tsx');
    expect(modal).toContain("import dynamic from 'next/dynamic'");
    expect(modal).toMatch(/dynamic\([\s\S]*import\(['"]\.\/MarkdownEditor/);
  });

  it('loads wallet connection UI on demand', () => {
    const button = source('components/wallet/WalletButton.tsx');
    expect(button).toContain("import dynamic from 'next/dynamic'");
    expect(button).toMatch(/dynamic\([\s\S]*import\(['"]@\/components\/wallet\//);
  });
});
