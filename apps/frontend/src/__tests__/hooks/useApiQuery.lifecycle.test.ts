import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useApiQuery } from '@/hooks/useApiQuery';

describe('useApiQuery lifecycle', () => {
  it('clears an earlier error when a subsequent refresh succeeds', async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('temporary outage'))
      .mockResolvedValueOnce('recovered');
    const { result } = renderHook(() => useApiQuery(['status'], fetcher));

    await waitFor(() => expect(result.current.error).toBe('temporary outage'));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.data).toBe('recovered'));

    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('does not publish an error from a query whose key was superseded', async () => {
    let rejectFirst!: (reason: Error) => void;
    const first = new Promise<string>((_resolve, reject) => {
      rejectFirst = reject;
    });
    const fetcher = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce('current');
    const { result, rerender } = renderHook(({ id }) => useApiQuery(['item', id], fetcher), {
      initialProps: { id: 'old' },
    });

    rerender({ id: 'new' });
    await waitFor(() => expect(result.current.data).toBe('current'));
    await act(async () => rejectFirst(new Error('stale failure')));

    expect(result.current.data).toBe('current');
    expect(result.current.error).toBeNull();
  });
});
