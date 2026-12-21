import { test as base, Page } from '@playwright/test';

export interface WalletMockConfig {
  publicKey?: string;
  network?: 'TESTNET' | 'PUBLIC';
  isInstalled?: boolean;
  /**
   * Signing behaviour — issue #1682:
   *  - `approve` (default): resolve with the (mock-)signed XDR.
   *  - `reject`: reject with a Freighter-style user-rejection error.
   *  - `timeout`: never settle, exercising pending/timeout UI handling.
   */
  signMode?: 'approve' | 'reject' | 'timeout';
}

/**
 * Default deterministic test wallet keypair
 */
export const TEST_WALLET = {
  publicKey: 'GBQWPX7ZCWVLWZHYQAJMDJ4XYFMXRKNMZOVKN7MXGWPMZZZSZCDXWVT7',
  secretKey: 'SBZVVF23OMMMKCTC2KEZQMKHQCVHCYABKUUZMXUAXW3WKWJPCHFKVIQQ',
  network: 'TESTNET' as const,
};

/**
 * Mock Freighter wallet for deterministic E2E tests.
 * Injects a fake Freighter API into the page context before navigation.
 */
export function mockWallet(page: Page, config: WalletMockConfig = {}) {
  const {
    publicKey = TEST_WALLET.publicKey,
    network = TEST_WALLET.network,
    isInstalled = true,
    signMode = 'approve',
  } = config;

  return page.addInitScript(
    ({ pk, net, installed, mode }) => {
      if (!installed) {
        // Freighter not installed scenario
        (window as any).freighter = undefined;
        return;
      }

      // Signing ledger lives on the page so specs can assert on the XDRs the
      // app asked the wallet to sign (API state assertion for #1682).
      const signCalls: string[] = [];

      // Mock Freighter API
      (window as any).freighter = {
        isConnected: () => Promise.resolve(true),

        getPublicKey: async () => {
          return pk;
        },

        getNetwork: async () => {
          return net;
        },

        getNetworkDetails: async () => {
          return {
            network: net,
            networkPassphrase:
              net === 'TESTNET'
                ? 'Test SDF Network ; September 2015'
                : 'Public Global Stellar Network ; September 2015',
          };
        },

        signTransaction: async (xdr: string, opts?: any) => {
          signCalls.push(xdr);

          if (mode === 'reject') {
            throw new Error('User rejected the transaction in Freighter.');
          }
          if (mode === 'timeout') {
            // Never settles: exercises the app's pending/timeout handling.
            return new Promise(() => undefined as any) as any;
          }
          // approve — echo a mock-signed envelope back to the app.
          return xdr;
        },

        signAuthEntry: async (entryXdr: string, opts?: any) => {
          return entryXdr;
        },

        signBlob: async (blob: string, opts?: any) => {
          return blob;
        },

        // Additional methods for completeness
        isAllowed: () => Promise.resolve(true),
        setAllowed: () => Promise.resolve(),
        getUserInfo: async () => ({
          publicKey: pk,
        }),
      };

      // Also expose on window for easier debugging and spec assertions.
      (window as any).__WALLET_MOCK__ = {
        publicKey: pk,
        network: net,
        signMode: mode,
        signCalls,
      };
    },
    { pk: publicKey, net: network, installed: isInstalled, mode: signMode }
  );
}

/**
 * Extended test fixture that automatically mocks Freighter wallet.
 */
export const testWithWallet = base.extend<{
  walletPage: Page;
  mockWalletConfig: WalletMockConfig;
}>({
  mockWalletConfig: [
    {
      publicKey: TEST_WALLET.publicKey,
      network: 'TESTNET',
      isInstalled: true,
    },
    { option: true },
  ],

  walletPage: async ({ page, mockWalletConfig }, use) => {
    await mockWallet(page, mockWalletConfig);
    await use(page);
  },
});

export { expect } from '@playwright/test';
