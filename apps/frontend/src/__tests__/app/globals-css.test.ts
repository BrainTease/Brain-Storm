import fs from 'fs';
import path from 'path';

import { describe, it, expect, beforeAll } from 'vitest';

describe('globals.css - CSS cleanup', () => {
  let cssContent: string;

  beforeAll(() => {
    const cssPath = path.join(__dirname, '../../app/globals.css');
    cssContent = fs.readFileSync(cssPath, 'utf-8');
  });

  it('contains animate-shimmer utility', () => {
    expect(cssContent).toContain('.animate-shimmer');
    expect(cssContent).toContain('animation: shimmer 2s infinite linear');
  });

  it('contains skip-link utility', () => {
    expect(cssContent).toContain('.skip-link');
  });

  it('relies on Tailwind’s built-in sr-only utility instead of a duplicate rule (#1286)', () => {
    expect(cssContent).not.toMatch(/^\.sr-only\s*\{/m);
  });

  it('contains focus-visible styling', () => {
    expect(cssContent).toContain(':focus-visible');
  });

  it('does not contain orphaned animate-pulse-rtl-mirror', () => {
    expect(cssContent).not.toContain('animate-pulse-rtl-mirror');
  });

  it('does not contain orphaned pulse-rtl keyframe', () => {
    expect(cssContent).not.toContain('@keyframes pulse-rtl');
  });

  it('respects prefers-reduced-motion', () => {
    expect(cssContent).toContain('prefers-reduced-motion');
  });

  it('has proper CSS structure', () => {
    expect(cssContent).toContain('@tailwind base');
    expect(cssContent).toContain('@tailwind components');
    expect(cssContent).toContain('@tailwind utilities');
  });

  it('keeps the Tailwind theme connected to the shared design token module', () => {
    const tailwindPath = path.join(__dirname, '../../../tailwind.config.js');
    const tailwindConfig = fs.readFileSync(tailwindPath, 'utf-8');

    expect(tailwindConfig).toContain("require('./src/styles/tokens')");
    expect(tailwindConfig).toContain('spacing: tokens.spacing');
    expect(tailwindConfig).toContain('colors: {');
  });

  it('keeps global CSS color declarations on custom properties or explicit accessibility colors', () => {
    const colorDeclarations =
      cssContent.match(
        /(?:^|[;{])\s*(?:color|background(?:-color)?|border(?:-[a-z]+)?-color)\s*:\s*([^;}]+)/g
      ) ?? [];
    const untokenized = colorDeclarations.filter((declaration) => {
      const value = declaration.split(':').slice(1).join(':').trim();
      return !value.includes('var(--') && !/^#(?:1d4ed8|ffffff|2563eb)$/i.test(value);
    });

    expect(untokenized).toEqual([]);
  });
});
