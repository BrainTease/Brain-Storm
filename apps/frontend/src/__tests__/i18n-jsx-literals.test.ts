/** Guards issue #1620: user-facing JSX text belongs in the locale messages. */
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const APP_DIR = path.resolve(__dirname, '../app');
const UI_TEXT = /^(?:[A-Z][a-z]+(?:\s+[a-z]+){0,5}[.!?]?|Loading\.\.\.)$/;

function appFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return appFiles(file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

describe('JSX localization guard - Issue #1620', () => {
  it('uses locale keys instead of hard-coded user-facing JSX text', () => {
    const offenders = appFiles(APP_DIR).flatMap((file) => {
      const source = fs.readFileSync(file, 'utf8');
      const matches = [...source.matchAll(/>([^<>{}\n]+)</g)];
      return matches
        .filter(([, text]) => UI_TEXT.test(text.trim()))
        .map(([, text]) => `${path.relative(APP_DIR, file)}: ${text.trim()}`);
    });

    expect(offenders).toEqual([]);
  });
});
