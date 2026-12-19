import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TransactionModal } from '@/components/wallet/TransactionModal';
import { toast } from '@/lib/toast';

// Stub only the hook; the modal still uses the module's real network config.
vi.mock('@/lib/wallet', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/wallet')>()),
  useWallet: () => ({ address: 'GABC1234', signTransaction: vi.fn() }),
}));

// Stub toast
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('TransactionModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders in build step with description', () => {
    render(
      <TransactionModal
        xdr="AAAA=="
        description="Enroll in course"
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );
    expect(screen.getByText('Review Transaction')).toBeInTheDocument();
    expect(screen.getByText('Enroll in course')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign/i })).toBeInTheDocument();
  });

  it('shows the signing address', () => {
    render(<TransactionModal xdr="AAAA==" onClose={onClose} />);
    expect(screen.getByText('GABC1234')).toBeInTheDocument();
  });

  it('calls onClose when Cancel is clicked in build step', () => {
    render(<TransactionModal xdr="AAAA==" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('closes on Escape key in build step', () => {
    render(<TransactionModal xdr="AAAA==" onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('renders step indicator with four steps', () => {
    render(<TransactionModal xdr="AAAA==" onClose={onClose} />);
    expect(screen.getByText('Review')).toBeInTheDocument();
    expect(screen.getByText('Sign')).toBeInTheDocument();
    expect(screen.getByText('Submit')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
  });
});

describe('TransactionModal timeout handling - issue #1621', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation((url: string) =>
          Promise.resolve(
            url.endsWith('/transactions')
              ? { ok: true, json: async () => ({ hash: 'tx-hash' }) }
              : { ok: false, json: async () => ({}) }
          )
        )
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows a failure and reports the timeout when Horizon never confirms', async () => {
    render(<TransactionModal xdr="AAAA==" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /sign/i }));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    for (let elapsed = 0; elapsed < 30_000; elapsed += 2_000) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
    }

    await waitFor(() => {
      expect(
        screen.getByText('Confirmation timeout. Check explorer for status.')
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith('Confirmation timeout. Check explorer for status.');
  });
});
