import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const { mockPush, mockAuth } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockAuth: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => mockAuth() }));

import { ProtectedRoute } from '@/components/ProtectedRoute';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ProtectedRoute redirects - Issue #1618', () => {
  it('waits for auth hydration before showing content or redirecting', () => {
    mockAuth.mockReturnValue({ isLoading: true, token: null });

    render(
      <ProtectedRoute>
        <div>Private content</div>
      </ProtectedRoute>
    );

    expect(screen.getByText('Loading...')).toBeTruthy();
    expect(screen.queryByText('Private content')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('redirects unauthenticated users to login and hides protected content', () => {
    mockAuth.mockReturnValue({ isLoading: false, token: null });

    render(
      <ProtectedRoute>
        <div>Private content</div>
      </ProtectedRoute>
    );

    expect(screen.queryByText('Private content')).toBeNull();
    expect(mockPush).toHaveBeenCalledWith('/auth/login');
  });

  it('renders protected content for authenticated users without redirecting', () => {
    mockAuth.mockReturnValue({ isLoading: false, token: 'session-token' });

    render(
      <ProtectedRoute>
        <div>Private content</div>
      </ProtectedRoute>
    );

    expect(screen.getByText('Private content')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
