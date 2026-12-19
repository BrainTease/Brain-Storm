import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('search=design&level=beginner&sort=popular'),
}));
vi.mock('swr/infinite', () => ({
  default: () => ({
    data: undefined,
    error: undefined,
    isLoading: true,
    isValidating: false,
    size: 1,
    setSize: vi.fn(),
  }),
}));

import { useCourseSearch } from '@/hooks/useCourseSearch';

describe('useCourseSearch filters', () => {
  beforeEach(() => push.mockClear());

  it('initializes filters from the current URL', () => {
    const { result } = renderHook(() => useCourseSearch());
    expect(result.current.filters).toMatchObject({
      query: 'design',
      level: 'beginner',
      sort: 'popular',
    });
  });

  it('applies a filter and synchronizes it to the URL', () => {
    const { result } = renderHook(() => useCourseSearch());
    act(() => result.current.applyFilter('category', 'science'));
    expect(push).toHaveBeenCalledWith(
      '/courses?search=design&level=beginner&category=science&sort=popular',
      { scroll: false }
    );
    expect(result.current.category).toBe('science');
  });

  it('clears all filters and restores the default sort', () => {
    const { result } = renderHook(() => useCourseSearch());
    act(() => result.current.clearAll());
    expect(push).toHaveBeenCalledWith('/courses', { scroll: false });
    expect(result.current.filters).toMatchObject({
      level: '',
      category: '',
      duration: '',
      language: '',
      price: '',
      sort: 'newest',
    });
  });
});
