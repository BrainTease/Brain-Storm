import { toDate } from './date';

describe('toDate', () => {
  it('returns the same Date instance', () => {
    const d = new Date('2024-01-01T00:00:00Z');
    expect(toDate(d)).toBe(d);
  });

  it('converts epoch milliseconds', () => {
    expect(toDate(0).getTime()).toBe(0);
  });

  it('parses date strings', () => {
    expect(toDate('2024-03-15T12:00:00Z').toISOString()).toBe('2024-03-15T12:00:00.000Z');
  });
});
