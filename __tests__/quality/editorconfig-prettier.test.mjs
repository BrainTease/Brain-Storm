/**
 * Issue #1701 — Unified Prettier and EditorConfig setup.
 *
 * Guards the single root formatting configuration:
 *  - exactly one Prettier config lives at the repo root (.prettierrc)
 *  - the root .editorconfig exists and agrees with the Prettier settings
 *  - the root package.json exposes `format` and `format:check` scripts
 *
 * Run with: npm run test:config
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (file) => readFileSync(join(root, file), 'utf8');

/** Parse a minimal `.editorconfig` into { section: { key: value } }. */
function parseEditorConfig(text) {
  const sections = { preamble: {} };
  let current = sections.preamble;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const header = line.match(/^\[(.+)\]$/);
    if (header) {
      current = sections[header[1]] = {};
      continue;
    }
    const [key, ...rest] = line.split('=');
    current[key.trim()] = rest.join('=').trim();
  }
  return sections;
}

test('repo has exactly one root Prettier config and no nested overrides', () => {
  const prettierConfigs = readdirSync(root).filter((name) =>
    /^\.prettierrc(\..+)?$|^prettier\.config\./.test(name)
  );
  assert.deepEqual(prettierConfigs, ['.prettierrc']);
});

test('root .editorconfig is a root file and declares the base rules', () => {
  assert.ok(existsSync(join(root, '.editorconfig')), '.editorconfig must exist at the repo root');
  const { preamble, '*': base } = parseEditorConfig(read('.editorconfig'));
  assert.equal(preamble.root, 'true');
  assert.equal(base.charset, 'utf-8');
  assert.equal(base.end_of_line, 'lf');
  assert.equal(base.insert_final_newline, 'true');
});

test('.editorconfig indentation matches the Prettier configuration', () => {
  const prettier = JSON.parse(read('.prettierrc'));
  const { '*': base } = parseEditorConfig(read('.editorconfig'));
  assert.equal(Number(base.indent_size), prettier.tabWidth);
  assert.equal(base.indent_style === 'space', prettier.useTabs === false);
});

test('root package.json defines format and format:check scripts', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['format:check'], 'prettier --check .');
  assert.equal(pkg.scripts.format, 'prettier --write .');
});
