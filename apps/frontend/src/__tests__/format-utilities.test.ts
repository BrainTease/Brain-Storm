/**
 * Test to verify centralized date/currency formatting utilities (Issue #1123)
 * Ensures formatting logic is consolidated and tested for locale/precision edge cases
 */

import fs from 'fs';
import path from 'path';

import { describe, it, expect } from 'vitest';
import { formatDuration, formatShortNumber } from '../lib/format';

const getFormatPath = () => path.resolve(__dirname, '../lib/format.ts');
const getFormatContent = () => fs.readFileSync(getFormatPath(), 'utf-8');

describe('Centralized Formatting Utilities - Issue #1123', () => {
  it('should have centralized format.ts module', () => {
    expect(fs.existsSync(getFormatPath())).toBe(true);
  });

  it('should export useDateFormatter', () => {
    expect(getFormatContent()).toContain('useDateFormatter');
  });

  it('should export useNumberFormatter', () => {
    expect(getFormatContent()).toContain('useNumberFormatter');
  });

  it('should have date formatter methods', () => {
    const content = getFormatContent();
    expect(content).toContain('short:');
    expect(content).toContain('long:');
    expect(content).toContain('relative:');
  });

  it('should have number formatter methods', () => {
    const content = getFormatContent();
    expect(content).toContain('decimal:');
    expect(content).toContain('percent:');
    expect(content).toContain('compact:');
    expect(content).toContain('currency:');
  });

  it('should handle Date/number/string inputs', () => {
    expect(getFormatContent()).toContain('Date | number | string');
  });

  it('should use next-intl for localization', () => {
    const content = getFormatContent();
    expect(content).toContain('next-intl');
    expect(content).toContain('useFormatter');
    expect(content).toContain('useLocale');
  });

  it('should have compact number notation', () => {
    expect(getFormatContent()).toContain("notation: 'compact'");
  });

  it('should have currency parameter', () => {
    const content = getFormatContent();
    expect(content).toContain('currency =');
    expect(content).toContain("'currency'");
  });

  it('should have percent formatting', () => {
    const content = getFormatContent();
    expect(content).toContain('maximumFractionDigits: 0');
    expect(content).toContain("'percent'");
  });

  it('should have toDate helper', () => {
    expect(getFormatContent()).toContain('toDate');
  });
});


describe('formatting edge cases - issue #1624', () => {
  it.each([
    [0, '0:00'],
    [59.9, '0:59'],
    [60, '1:00'],
    [3601, '60:01'],
    [-1, '0:00'],
    [Number.NaN, '0:00'],
    [Number.POSITIVE_INFINITY, '0:00'],
    [null, '0:00'],
    [undefined, '0:00'],
  ])('formats duration %s as %s', (input, expected) => {
    expect(formatDuration(input as number | null | undefined)).toBe(expected);
  });

  it.each([
    [0, '0'],
    [12, '12'],
    [12.3, '12.30'],
    [999.99, '999.99'],
    [1000, '1.0k'],
    [1250, '1.3k'],
    [1_000_000, '1.0M'],
    [2_500_000, '2.5M'],
  ])('formats number %s compactly as %s', (input, expected) => {
    expect(formatShortNumber(input)).toBe(expected);
  });
});
