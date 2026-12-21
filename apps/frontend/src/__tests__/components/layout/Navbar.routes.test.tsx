import { describe, expect, it } from 'vitest';
import { getVisibleNavLinks, isLinkActive, NAV_LINK_DEFINITIONS } from '@/components/layout/Navbar';

describe('navigation route definitions', () => {
  it('provides unique, absolute paths for every navigation link', () => {
    const paths = NAV_LINK_DEFINITIONS.map(({ href }) => href);
    expect(paths.every((path) => path.startsWith('/'))).toBe(true);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('filters authenticated links based on the signed-in state', () => {
    expect(getVisibleNavLinks(false).every(({ requiresAuth }) => !requiresAuth)).toBe(true);
    expect(getVisibleNavLinks(true).length).toBeGreaterThanOrEqual(
      getVisibleNavLinks(false).length
    );
  });

  it('matches exact paths and nested routes when determining the active link', () => {
    expect(isLinkActive('/courses', '/courses')).toBe(true);
    expect(isLinkActive('/courses/42', '/courses')).toBe(true);
    expect(isLinkActive('/courseware', '/courses')).toBe(false);
  });
});
