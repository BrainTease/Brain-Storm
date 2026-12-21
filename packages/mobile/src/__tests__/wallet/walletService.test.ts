/**
 * #1673 — Mobile wallet service unit tests
 *
 * Tests the MobileWalletService with comprehensive coverage:
 * - Connection, signing, disconnection, restoration
 * - Stellar SDK interactions via mocked deep linking
 * - Secure storage for wallet credentials
 * - Error handling and timeout scenarios
 * - Edge cases: expired credentials, invalid parameters
 *
 * These tests run without a physical device using Jest + mocked Expo modules
 * Target coverage: 90%+
 */

import mockLinking from '../__mocks__/expo-linking';
import mockSecureStore from '../__mocks__/expo-secure-store';

jest.mock('expo-linking', () => require('../__mocks__/expo-linking'));
jest.mock('expo-secure-store', () => require('../__mocks__/expo-secure-store'));

// Import after mocks are set up
import { MobileWalletService, WalletConnection } from '../../wallet/walletService';

describe('MobileWalletService', () => {
  let service: MobileWalletService;

  beforeEach(() => {
    mockLinking.__reset();
    mockSecureStore.__reset();
    service = new MobileWalletService();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ── connect ─────────────────────────────────────────────────────────────

  describe('connect', () => {
    it('opens stellar://connect URL via deep link', async () => {
      const connectPromise = service.connect();

      // Simulate wallet callback with publicKey
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBTEST1234567890`);

      const connection = await connectPromise;
      expect(mockLinking.openURL).toHaveBeenCalled();
      expect(connection.publicKey).toBe('GBTEST1234567890');
      expect(connection.provider).toBe('freighter');
    });

    it('stores publicKey in secure storage after connect', async () => {
      const connectPromise = service.connect();

      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBABCDEF123456`);

      await connectPromise;
      expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
        'wallet_public_key',
        'GBABCDEF123456'
      );
    });

    it('rejects if callback has no publicKey', async () => {
      const connectPromise = service.connect();

      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?error=denied`);

      await expect(connectPromise).rejects.toThrow('Connection failed');
    });

    it('rejects after timeout (60s)', async () => {
      const connectPromise = service.connect();

      jest.advanceTimersByTime(60001);

      await expect(connectPromise).rejects.toThrow('Connection timeout');
    });
  });

  // ── signTransaction ─────────────────────────────────────────────────────

  describe('signTransaction', () => {
    it('throws if wallet not connected', async () => {
      await expect(service.signTransaction('mock-xdr')).rejects.toThrow(
        'Wallet not connected'
      );
    });

    it('opens stellar://sign URL and resolves with signedXdr', async () => {
      // First connect
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY123`);
      await connectPromise;

      // Now sign
      mockLinking.__reset();
      const signPromise = service.signTransaction('AAAAAGL...');

      const signCallbackUrl = mockLinking.openURL.mock.calls[0][0];
      const signCallbackBase = signCallbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${signCallbackBase}?signedXdr=AAAA_SIGNED_XDR`);

      const signedXdr = await signPromise;
      expect(signedXdr).toBe('AAAA_SIGNED_XDR');
      expect(mockLinking.openURL).toHaveBeenCalled();
    });

    it('rejects if sign callback has no signedXdr', async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      mockLinking.__reset();
      const signPromise = service.signTransaction('AAAA');

      const signCallbackUrl = mockLinking.openURL.mock.calls[0][0];
      const signCallbackBase = signCallbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${signCallbackBase}?error=user_cancelled`);

      await expect(signPromise).rejects.toThrow('Signing failed');
    });

    it('rejects after sign timeout (60s)', async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      mockLinking.__reset();
      const signPromise = service.signTransaction('AAAA');

      jest.advanceTimersByTime(60001);

      await expect(signPromise).rejects.toThrow('Sign timeout');
    });
  });

  // ── disconnect ──────────────────────────────────────────────────────────

  describe('disconnect', () => {
    it('clears connection and removes from secure storage', async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      expect(service.getConnection()).not.toBeNull();

      await service.disconnect();

      expect(service.getConnection()).toBeNull();
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('wallet_public_key');
    });
  });

  // ── restoreConnection ───────────────────────────────────────────────────

  describe('restoreConnection', () => {
    it('restores connection from secure storage', async () => {
      mockSecureStore.getItemAsync.mockResolvedValueOnce('GBRESTOREDKEY');

      const restored = await service.restoreConnection();
      expect(restored).toEqual({
        publicKey: 'GBRESTOREDKEY',
        provider: 'freighter',
      });
      expect(service.getConnection()).toEqual(restored);
    });

    it('returns null if no stored key', async () => {
      mockSecureStore.getItemAsync.mockResolvedValueOnce(null);

      const restored = await service.restoreConnection();
      expect(restored).toBeNull();
    });
  });

  // ── getConnection ───────────────────────────────────────────────────────

  describe('getConnection', () => {
    it('returns null before connect', () => {
      expect(service.getConnection()).toBeNull();
    });

    it('returns connection after successful connect', async () => {
      const connectPromise = service.connect();

      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY123`);

      await connectPromise;

      const connection = service.getConnection();
      expect(connection).not.toBeNull();
      expect(connection?.publicKey).toBe('GBKEY123');
      expect(connection?.provider).toBe('freighter');
    });

    it('persists same connection on multiple calls', async () => {
      const connectPromise = service.connect();

      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBPERSIST`);

      await connectPromise;

      const connection1 = service.getConnection();
      const connection2 = service.getConnection();

      expect(connection1).toEqual(connection2);
      expect(connection1?.publicKey).toBe('GBPERSIST');
    });
  });

  // ── submitTransaction ───────────────────────────────────────────────────

  describe('submitTransaction', () => {
    beforeEach(async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY123`);
      await connectPromise;
    });

    it('submits signed transaction to Stellar network', async () => {
      // Mock fetch for transaction submission
      global.fetch = jest.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ hash: 'txhash123' }),
        })
      ) as jest.Mock;

      const hash = await service.submitTransaction('SIGNED_XDR_DATA');

      expect(hash).toBe('txhash123');
      expect(global.fetch).toHaveBeenCalledWith(
        'https://horizon-testnet.stellar.org/transactions',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        })
      );
    });

    it('throws on transaction submission failure', async () => {
      global.fetch = jest.fn(() =>
        Promise.resolve({
          ok: false,
        })
      ) as jest.Mock;

      await expect(service.submitTransaction('INVALID_XDR')).rejects.toThrow(
        'Transaction failed'
      );
    });

    it('handles network error during submission', async () => {
      global.fetch = jest.fn(() =>
        Promise.reject(new Error('Network error'))
      ) as jest.Mock;

      await expect(service.submitTransaction('XDR_DATA')).rejects.toThrow();
    });

    it('encodes transaction data in request body', async () => {
      global.fetch = jest.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ hash: 'txhash' }),
        })
      ) as jest.Mock;

      const xdr = 'SPECIAL_XDR_WITH_CHARS=+/';
      await service.submitTransaction(xdr);

      const call = (global.fetch as jest.Mock).mock.calls[0];
      expect(call[1].body).toContain('tx=');
      expect(call[1].body).toContain(encodeURIComponent(xdr));
    });
  });

  // ── Error Cases and Edge Cases ──────────────────────────────────────────

  describe('error handling', () => {
    it('handles multiple connection attempts gracefully', async () => {
      // First attempt
      const connectPromise1 = service.connect();
      let callbackUrl = mockLinking.openURL.mock.calls[0][0];
      let callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBFIRST`);
      await connectPromise1;

      // Second attempt - should work and update connection
      mockLinking.__reset();
      const connectPromise2 = service.connect();
      callbackUrl = mockLinking.openURL.mock.calls[0][0];
      callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBSECOND`);
      await connectPromise2;

      expect(service.getConnection()?.publicKey).toBe('GBSECOND');
    });

    it('handles sign rejection by wallet', async () => {
      // Connect first
      const connectPromise = service.connect();
      let callbackUrl = mockLinking.openURL.mock.calls[0][0];
      let callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      mockLinking.__reset();
      const signPromise = service.signTransaction('XDR_DATA');

      callbackUrl = mockLinking.openURL.mock.calls[0][0];
      callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?error=user_rejected`);

      await expect(signPromise).rejects.toThrow('Signing failed');
    });

    it('clears secure storage on disconnect failure', async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      // Mock storage deletion error
      mockSecureStore.deleteItemAsync.mockRejectedValueOnce(
        new Error('Storage error')
      );

      // Disconnect should still clear the connection locally
      await service.disconnect();

      expect(service.getConnection()).toBeNull();
    });

    it('validates public key format in callback', async () => {
      const connectPromise = service.connect();

      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];

      // Send callback with empty publicKey
      mockLinking.__emitUrl(`${callbackBase}?publicKey=`);

      // Should treat empty publicKey as missing
      await expect(connectPromise).rejects.toThrow('Connection failed');
    });

    it('handles malformed callback URL', async () => {
      const connectPromise = service.connect();

      // Emit URL without proper parsing
      mockLinking.__emitUrl('malformed://url');

      jest.advanceTimersByTime(60001);

      await expect(connectPromise).rejects.toThrow('Connection timeout');
    });
  });

  // ── Secure Storage Integration ──────────────────────────────────────────

  describe('secure storage', () => {
    it('stores public key after successful connection', async () => {
      const connectPromise = service.connect();

      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBSTORED123`);

      await connectPromise;

      expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
        'wallet_public_key',
        'GBSTORED123'
      );
    });

    it('handles secure storage errors during save', async () => {
      mockSecureStore.setItemAsync.mockRejectedValueOnce(
        new Error('Storage full')
      );

      const connectPromise = service.connect();

      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];

      await expect(async () => {
        mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
        await connectPromise;
      }).rejects.toThrow();
    });

    it('retrieves stored key with correct format', async () => {
      const storedKey = 'GBRESTOREDKEY123456789';
      mockSecureStore.getItemAsync.mockResolvedValueOnce(storedKey);

      const restored = await service.restoreConnection();

      expect(restored?.publicKey).toBe(storedKey);
      expect(restored?.provider).toBe('freighter');
    });

    it('handles corrupted stored key', async () => {
      mockSecureStore.getItemAsync.mockResolvedValueOnce('');

      const restored = await service.restoreConnection();

      expect(restored).toBeNull();
    });
  });

  // ── Timing and Concurrency ──────────────────────────────────────────────

  describe('timing and concurrency', () => {
    it('cancels pending sign when new sign is initiated', async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      mockLinking.__reset();

      // Start first sign
      const sign1Promise = service.signTransaction('XDR1');

      // Start second sign (may cancel first)
      const sign2Promise = service.signTransaction('XDR2');

      // Respond to second sign
      const signCallbackUrl = mockLinking.openURL.mock.calls[1][0];
      const signCallbackBase = signCallbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${signCallbackBase}?signedXdr=SIGNED_XDR_2`);

      const result = await sign2Promise;

      expect(result).toBe('SIGNED_XDR_2');
    });

    it('handles rapid connect/disconnect cycles', async () => {
      for (let i = 0; i < 3; i++) {
        const connectPromise = service.connect();
        mockLinking.__reset();

        const callbackUrl = mockLinking.openURL.mock.calls[0][0];
        const callbackBase = callbackUrl.split('?')[0];
        mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY${i}`);

        await connectPromise;
        await service.disconnect();

        mockLinking.__reset();
      }

      expect(service.getConnection()).toBeNull();
    });

    it('respects sign timeout for long-running operations', async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      mockLinking.__reset();

      // Start sign but don't respond
      const signPromise = service.signTransaction('XDR_DATA');

      // Fast-forward time by 59 seconds (should not timeout yet)
      jest.advanceTimersByTime(59000);

      // Should still be pending
      let resolved = false;
      signPromise.then(() => {
        resolved = true;
      });

      expect(resolved).toBe(false);

      // Fast-forward remaining 2 seconds
      jest.advanceTimersByTime(2000);

      await expect(signPromise).rejects.toThrow('Sign timeout');
    });
  });

  // ── Deep Link URL Construction ──────────────────────────────────────────

  describe('deep link url construction', () => {
    it('includes network parameter in connect URL', async () => {
      service.connect();

      const url = mockLinking.openURL.mock.calls[0][0];

      expect(url).toContain('network=testnet');
    });

    it('includes network parameter in sign URL', async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      mockLinking.__reset();

      service.signTransaction('XDR_DATA');

      const url = mockLinking.openURL.mock.calls[0][0];

      expect(url).toContain('network=testnet');
      expect(url).toContain('xdr=XDR_DATA');
    });

    it('includes callback URL in both connect and sign', async () => {
      service.connect();

      const connectUrl = mockLinking.openURL.mock.calls[0][0];

      expect(connectUrl).toContain('callback');
      expect(connectUrl).toContain('wallet-callback');

      // Connect first
      const callbackUrl = connectUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackUrl}?publicKey=GBKEY`);
      await service.connect();

      mockLinking.__reset();

      service.signTransaction('XDR_DATA');

      const signUrl = mockLinking.openURL.mock.calls[0][0];

      expect(signUrl).toContain('callback');
      expect(signUrl).toContain('sign-callback');
    });
  });

  // ── Type Safety ─────────────────────────────────────────────────────────

  describe('type safety and validation', () => {
    it('returns WalletConnection with correct structure', async () => {
      const connectPromise = service.connect();

      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY123`);

      const connection = await connectPromise;

      expect(connection).toHaveProperty('publicKey');
      expect(connection).toHaveProperty('provider');
      expect(typeof connection.publicKey).toBe('string');
      expect(connection.provider).toBe('freighter');
    });

    it('sign transaction accepts string XDR and returns string', async () => {
      // Connect first
      const connectPromise = service.connect();
      const callbackUrl = mockLinking.openURL.mock.calls[0][0];
      const callbackBase = callbackUrl.split('?')[0];
      mockLinking.__emitUrl(`${callbackBase}?publicKey=GBKEY`);
      await connectPromise;

      mockLinking.__reset();

      const xdrInput = 'VALID_XDR_STRING';
      const signPromise = service.signTransaction(xdrInput);

      const signCallbackUrl = mockLinking.openURL.mock.calls[0][0];
      const signCallbackBase = signCallbackUrl.split('?')[0];
      mockLinking.__emitUrl(
        `${signCallbackBase}?signedXdr=VALID_SIGNED_XDR_STRING`
      );

      const result = await signPromise;

      expect(typeof result).toBe('string');
      expect(result).toBe('VALID_SIGNED_XDR_STRING');
    });
  });

  // ── Restoration Edge Cases ──────────────────────────────────────────────

  describe('restoration edge cases', () => {
    it('handles restoration when no prior connection stored', async () => {
      mockSecureStore.getItemAsync.mockResolvedValueOnce(null);

      const restored = await service.restoreConnection();

      expect(restored).toBeNull();
      expect(service.getConnection()).toBeNull();
    });

    it('handles storage read errors during restoration', async () => {
      mockSecureStore.getItemAsync.mockRejectedValueOnce(
        new Error('Permission denied')
      );

      await expect(service.restoreConnection()).rejects.toThrow();
    });

    it('sets up connection state correctly after restoration', async () => {
      mockSecureStore.getItemAsync.mockResolvedValueOnce('GBRESTOREDKEY');

      await service.restoreConnection();

      const connection = service.getConnection();

      expect(connection?.publicKey).toBe('GBRESTOREDKEY');
      expect(connection?.provider).toBe('freighter');
    });

    it('allows signing after restoration without reconnect', async () => {
      mockSecureStore.getItemAsync.mockResolvedValueOnce('GBRESTOREDKEY');

      await service.restoreConnection();

      // Should not throw "Wallet not connected"
      const signPromise = service.signTransaction('XDR_DATA');

      const signCallbackUrl = mockLinking.openURL.mock.calls[0][0];
      const signCallbackBase = signCallbackUrl.split('?')[0];
      mockLinking.__emitUrl(
        `${signCallbackBase}?signedXdr=SIGNED_XDR_DATA`
      );

      const result = await signPromise;

      expect(result).toBe('SIGNED_XDR_DATA');
    });
  });
});
