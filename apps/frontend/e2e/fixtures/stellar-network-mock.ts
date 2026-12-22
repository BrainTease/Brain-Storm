import type { Page } from '@playwright/test';

/**
 * Reusable Stellar network mock for Playwright E2E — issues #1681 / #1683.
 *
 * Intercepts every request the app makes to Stellar Horizon and Soroban RPC
 * endpoints (both mainnet and testnet host shapes) and fulfils them with
 * deterministic fixtures, so course-enrollment and progress journeys never
 * depend on live network availability or wallet latency.
 *
 * Every intercepted request URL is recorded in `calls` so specs can assert on
 * API state ("the enrollment flow actually issued a contract invocation")
 * without parsing page internals.
 */

export interface StellarNetworkMock {
  /** Ordered list of intercepted Stellar RPC/Horizon URLs. */
  calls: string[];
  /** Ordered list of intercepted first-party API (`/api/**`) URLs. */
  apiCalls: string[];
}

/** A single canned Soroban contract event, shaped like `rpc.Api.EventResponse`. */
export function makeContractEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: '0000000123456789-0000000001',
    topic: [
      { value: { toString: () => 'analytics' } },
      { value: { toString: () => 'completed' } },
    ],
    value: { value: () => ({}) },
    ...overrides,
  };
}

/** Deterministic Horizon account envelope used for balance lookups. */
export const horizonAccountFixture = {
  id: 'GBQWPX7ZCWVLWZHYQAJMDJ4XYFMXRKNMZOVKN7MXGWPMZZZSZCDXWVT7',
  accountId: 'GBQWPX7ZCWVLWZHYQAJMDJ4XYFMXRKNMZOVKN7MXGWPMZZZSZCDXWVT7',
  sequence: '34875330350592',
  balances: [
    { asset_type: 'native', balance: '1000.0000000' },
    { asset_type: 'credit_alphanum4', asset_code: 'BST', balance: '500.0000000' },
  ],
};

/** Generic success envelope for Horizon transaction submission. */
export const horizonSubmitFixture = {
  hash: 'MOCK_TX_HASH_1681',
  ledger: 12345,
  successful: true,
};

/** Soroban RPC JSON-RPC style response frames. */
export function sorobanResponse(method: string, result: unknown) {
  return { jsonrpc: '2.0', id: 1, result: { method, ...(result as object) } };
}

const STELLAR_URL_PATTERNS = [
  '**/horizon.stellar.org/**',
  '**/horizon-testnet.stellar.org/**',
  '**/soroban.stellar.org/**',
  '**/soroban-testnet.stellar.org/**',
  '**/rpc.stellar.org/**',
];

/**
 * Install the Stellar network mocks on a page.
 *
 * @example
 * const stellar = mockStellarNetwork(page);
 * // ... drive the UI ...
 * expect(stellar.calls.length).toBeGreaterThan(0);
 */
export function mockStellarNetwork(page: Page): StellarNetworkMock {
  const calls: string[] = [];
  const apiCalls: string[] = [];

  for (const pattern of STELLAR_URL_PATTERNS) {
    page.route(pattern, async (route) => {
      calls.push(route.request().url());

      const url = route.request().url();

      // Soroban RPC endpoints — respond by method shape where detectable.
      if (/soroban|\/rpc/.test(url)) {
        const postData = route.request().postData() ?? '';
        if (postData.includes('getEvents') || url.includes('events')) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              events: [makeContractEvent()],
              latestLedger: 12345,
            }),
          });
        }
        if (postData.includes('getLatestLedger') || url.includes('ledger')) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ sequence: 12345 }),
          });
        }
        if (postData.includes('sendTransaction') || url.includes('transactions')) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              status: 'PENDING',
              hash: 'MOCK_SOROBAN_TX_1681',
            }),
          });
        }
        // Default: successful simulation frame.
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(sorobanResponse('simulateTransaction', { ok: true })),
        });
      }

      // Horizon endpoints.
      if (/\/accounts\//.test(url)) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(horizonAccountFixture),
        });
      }
      if (/\/transactions/.test(url)) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(horizonSubmitFixture),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
  }

  // Record (but do not alter) first-party API traffic so specs can assert
  // that the enrollment/progress flows hit the expected backend endpoints.
  page.route('**/api/**', async (route) => {
    apiCalls.push(route.request().url());
    await route.continue();
  });

  return { calls, apiCalls };
}
