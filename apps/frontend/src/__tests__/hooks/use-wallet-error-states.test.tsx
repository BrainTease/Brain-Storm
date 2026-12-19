/**
 * #1689: Frontend hook tests for `useWallet` error states.
 *
 * The core wallet provider is mocked at `@/lib/wallet`; SDK/adapter calls are
 * injected through the hook's `adapter` option so no network is touched.
 */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useWallet, createWalletService, type WalletAdapter } from '@/hooks/useWallet';
import * as walletModule from '@/lib/wallet';

type CoreValue = ReturnType<typeof walletModule.useWallet>;

vi.mock('@/lib/wallet', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useWallet: vi.fn() };
});

const baseCore = {
  address: null,
  truncatedAddress: null,
  network: 'TESTNET',
  networkMismatch: false,
  balance: null,
  bstBalance: null,
  isConnected: false,
  isConnecting: false,
  error: null,
  connect: vi.fn(),
  disconnect: vi.fn(),
  refreshBalances: vi.fn(),
  signTransaction: vi.fn(),
  clearError: vi.fn(),
};

function makeAdapter(overrides: Partial<WalletAdapter> = {}): WalletAdapter {
  return {
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn().mockResolvedValue(undefined),
    getPublicKey: vi.fn().mockResolvedValue(null),
    signTransaction: vi.fn(async (xdr: string) => xdr),
    submitTransaction: vi.fn().mockResolvedValue({ hash: 'abc' }),
    getBalance: vi.fn().mockResolvedValue({ balances: [] }),
    ...overrides,
  };
}

describe('useWallet (#1689) error states', () => {
  beforeEach(() => {
    vi.mocked(walletModule.useWallet).mockReturnValue({ ...baseCore } as unknown as CoreValue);
  });

  it('surfaces a core wallet error unchanged', () => {
    const coreError = new Error('Freighter not installed');
    vi.mocked(walletModule.useWallet).mockReturnValue({
      ...baseCore,
      error: coreError,
    } as unknown as CoreValue);

    const { result } = renderHook(() => useWallet({ adapter: makeAdapter() }));

    expect(result.current.error).toBe(coreError);
    expect(result.current.isConnected).toBe(false);
  });

  it('propagates a balance lookup failure from the adapter', async () => {
    const adapter = makeAdapter({
      getBalance: vi.fn().mockRejectedValue(new Error('Horizon unavailable')),
    });
    const { result } = renderHook(() => useWallet({ adapter }));

    await expect(result.current.fetchSdkStellarBalance('GABC')).rejects.toThrow(
      'Horizon unavailable'
    );
    expect(adapter.getBalance).toHaveBeenCalledWith('GABC');
  });

  it('propagates a transaction submission failure from walletService', async () => {
    const adapter = makeAdapter({
      submitTransaction: vi.fn().mockRejectedValue(new Error('tx_bad_seq')),
    });
    const { result } = renderHook(() => useWallet({ adapter }));

    await expect(result.current.walletService.submitTransaction('xdr')).rejects.toThrow(
      'tx_bad_seq'
    );
  });

  it('propagates a signing rejection (user declined) from walletService', async () => {
    const adapter = makeAdapter({
      signTransaction: vi.fn().mockRejectedValue(new Error('User declined')),
    });
    const { result } = renderHook(() => useWallet({ adapter }));

    await expect(result.current.walletService.signTransaction('xdr')).rejects.toThrow(
      'User declined'
    );
  });

  it('propagates connect failures from the adapter', async () => {
    const adapter = makeAdapter({
      connect: vi.fn().mockRejectedValue(new Error('Wallet locked')),
    });
    const service = createWalletService(adapter);

    await expect(service.connect()).rejects.toThrow('Wallet locked');
  });

  it('keeps the same walletService instance across re-renders with the same adapter', () => {
    const adapter = makeAdapter();
    const { result, rerender } = renderHook(() => useWallet({ adapter }));
    const first = result.current.walletService;

    rerender();

    expect(result.current.walletService).toBe(first);
  });
});
