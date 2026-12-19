/**
 * #1689: Frontend hook tests for the course filter hook (`useCourseSearch`).
 *
 * The issue refers to `useCourseFilters`; the filter state, URL sync and paging
 * for the course catalogue live in `useCourseSearch`, so that is the hook under test.
 *
 * Covered here: request-key construction (renderHook + provider mocks), the
 * fetcher error path, SWR error surfacing, empty pages and pagination.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
const setSize = vi.fn();

type KeyFn = (pageIndex: number, previousPageData: unknown) => string | null;
type Fetcher = (url: string) => Promise<unknown>;

interface SwrState {
  data: unknown;
  error: unknown;
  isLoading: boolean;
  isValidating: boolean;
  size: number;
}

let swrState: SwrState;
let capturedKey: KeyFn | undefined;
let capturedFetcher: Fetcher | undefined;

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(''),
}));

vi.mock('swr/infinite', () => ({
  default: (key: KeyFn, fetcher: Fetcher) => {
    capturedKey = key;
    capturedFetcher = fetcher;
    return { ...swrState, setSize };
  },
}));

import { useCourseSearch } from '@/hooks/useCourseSearch';

const course = (id: string) => ({ id, title: `Course ${id}`, level: 'beginner' as const });

describe('useCourseSearch (#1689) error states and paging', () => {
  beforeEach(() => {
    push.mockClear();
    setSize.mockClear();
    capturedKey = undefined;
    capturedFetcher = undefined;
    swrState = {
      data: undefined,
      error: undefined,
      isLoading: false,
      isValidating: false,
      size: 1,
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('surfaces an SWR error and returns no courses', () => {
    const boom = new Error('Failed to fetch courses');
    swrState = { ...swrState, error: boom };

    const { result } = renderHook(() => useCourseSearch());

    expect(result.current.error).toBe(boom);
    expect(result.current.courses).toEqual([]);
    expect(result.current.total).toBe(0);
    expect(result.current.hasMore).toBeFalsy();
  });

  it('fetcher rejects with a readable error when the API responds non-ok', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    );
    renderHook(() => useCourseSearch());

    expect(capturedFetcher).toBeDefined();
    await expect(capturedFetcher!('/courses?page=1')).rejects.toThrow('Failed to fetch courses');
  });

  it('fetcher propagates network failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Network down')));
    renderHook(() => useCourseSearch());

    await expect(capturedFetcher!('/courses?page=1')).rejects.toThrow('Network down');
  });
});

describe('useCourseSearch (#1689) request keys and paging', () => {
  beforeEach(() => {
    push.mockClear();
    setSize.mockClear();
    capturedKey = undefined;
    capturedFetcher = undefined;
    swrState = {
      data: undefined,
      error: undefined,
      isLoading: false,
      isValidating: false,
      size: 1,
    };
  });

  it('builds a null key once a previous page comes back empty (stops paging)', () => {
    renderHook(() => useCourseSearch());

    expect(capturedKey!(1, { data: [], total: 0, page: 1, limit: 12 })).toBeNull();
  });

  it('builds the first-page request with the default sort and page size', () => {
    renderHook(() => useCourseSearch());

    const key = capturedKey!(0, null);
    expect(key).toContain('/courses?');
    expect(key).toContain('sort=newest');
    expect(key).toContain('page=1');
    expect(key).toContain('limit=12');
  });

  it('flattens paged data into a single course list and reports total', () => {
    swrState = {
      ...swrState,
      data: [
        { data: [course('a'), course('b')], total: 3, page: 1, limit: 2 },
        { data: [course('c')], total: 3, page: 2, limit: 2 },
      ],
      size: 2,
    };

    const { result } = renderHook(() => useCourseSearch());

    expect(result.current.courses.map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(result.current.total).toBe(3);
    expect(result.current.hasMore).toBe(false);
  });

  it('reports hasMore when the last page is full', () => {
    const full = Array.from({ length: 12 }, (_, i) => course(`c${i}`));
    swrState = { ...swrState, data: [{ data: full, total: 40, page: 1, limit: 12 }] };

    const { result } = renderHook(() => useCourseSearch());

    expect(result.current.hasMore).toBe(true);
  });

  it('loadMore increments the page size by one', () => {
    swrState = { ...swrState, size: 2 };
    const { result } = renderHook(() => useCourseSearch());

    act(() => result.current.loadMore());

    expect(setSize).toHaveBeenCalledWith(3);
  });

  it('clearAll resets every filter even while in an error state', () => {
    swrState = { ...swrState, error: new Error('Failed to fetch courses') };
    const { result } = renderHook(() => useCourseSearch());

    act(() => result.current.applyFilter('level', 'advanced'));
    act(() => result.current.clearAll());

    expect(push).toHaveBeenLastCalledWith('/courses', { scroll: false });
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
