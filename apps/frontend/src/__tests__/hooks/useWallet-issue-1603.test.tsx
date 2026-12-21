import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import React, { type ReactNode } from 'react';
import { WalletProvider, useWallet } from '@/lib/wallet/WalletProvider';
import { useWalletStore } from '@/lib/wallet/walletStore';
import { fetchBalances } from '@/lib/wallet/balances';
import { getWalletAdapter } from '@/lib/wallet/adapters';

vi.mock('@/lib/wallet/balances', () => ({ fetchBalances: vi.fn() }));
vi.mock('@/lib/wallet/adapters', () => ({
  getWalletAdapter: vi.fn(),
  SUPPORTED_WALLETS: [
    {
      id: 'freighter',
      name: 'Freighter',
      description: '',
      installUrl: '',
      helpUrl: '',
      enabled: true,
    },
  ],
  WALLET_ADAPTERS: {},
  freighterAdapter: {},
  albedoAdapter: {},
  xbullAdapter: {},
  walletConnectAdapter: {},
}));

const address = 'GBQWPX7ZCWVLWZHYQAJMDJ4XYFMXRKNMZOVKN7MXGWPMZZZSZCDXWVT7';
const wrapper = ({ children }: { children: ReactNode }) =>
  React.createElement(WalletProvider, null, children);

describe('useWallet mocked adapter behavior (#1603)', () => {
  it('connects and signs through the selected wallet adapter', async () => {
    const adapter = {
      id: 'freighter',
      name: 'Freighter',
      description: '',
      installUrl: '',
      helpUrl: '',
      enabled: true,
      isInstalled: vi.fn(() => true),
      connect: vi.fn(async () => ({ publicKey: address, network: 'TESTNET' })),
      sign: vi.fn(async (xdr: string) => `signed:${xdr}`),
    };
    vi.mocked(getWalletAdapter).mockReturnValue(adapter as never);
    vi.mocked(fetchBalances).mockResolvedValue({ xlm: '12', bst: '34' } as never);
    useWalletStore.setState({
      address: null,
      network: null,
      balance: null,
      bstBalance: null,
      walletType: null,
      isConnecting: false,
      error: null,
      balanceError: false,
    });

    const { result } = renderHook(() => useWallet(), { wrapper });
    await act(async () => {
      await result.current.connect('freighter');
    });
    expect(adapter.connect).toHaveBeenCalledOnce();
    expect(result.current.address).toBe(address);
    await expect(result.current.signTransaction('transaction-xdr')).resolves.toBe(
      'signed:transaction-xdr'
    );
    expect(adapter.sign).toHaveBeenCalledWith('transaction-xdr');

    act(() => result.current.disconnect());
    await waitFor(() => expect(result.current.isConnected).toBe(false));
  });
});
