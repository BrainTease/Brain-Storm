import {
  assertValidTransactionXdr,
  getWalletPublicKey,
  mapTransactionError,
  signAndSubmitTransaction,
  signTransaction,
  submitTransaction,
  FreighterAdapter,
  MalformedTransactionError,
  StellarSubmitAdapter,
  TransactionSubmitError,
  WalletNotConnectedError,
  WalletRejectionError,
} from './transaction-signing';

/**
 * Branch coverage for error mapping, wallet edge cases and the sign-and-submit
 * cascade. Complements `transaction-signing.test.ts`.
 */

const VALID_PUBLIC_KEY = 'GBQWPX7ZCWVLWZHYQAJMDJ4XYFMXRKNMZOVKN7MXGWPMZZZSZCDXWVT7';
const SAMPLE_XDR = 'AAAAAgAAAABhello==';
const SIGNED_XDR = 'AAAAAgAAAABsigned==';

function wallet(overrides: Partial<FreighterAdapter> = {}): FreighterAdapter {
  return {
    isConnected: jest.fn().mockResolvedValue(true),
    getPublicKey: jest.fn().mockResolvedValue(VALID_PUBLIC_KEY),
    signTransaction: jest.fn().mockResolvedValue(SIGNED_XDR),
    ...overrides,
  };
}

function submitter(overrides: Partial<StellarSubmitAdapter> = {}): StellarSubmitAdapter {
  return {
    submitTransaction: jest.fn().mockResolvedValue({ hash: 'h1', status: 'SUCCESS', ledger: 7 }),
    ...overrides,
  };
}

describe('mapTransactionError — structured payloads', () => {
  it('maps a Horizon result code from the extras envelope', () => {
    expect(
      mapTransactionError({ extras: { result_codes: { transaction: 'tx_insufficient_fee' } } }),
    ).toMatch(/fee/i);
  });

  it('returns the raw Horizon code when it has no friendly mapping', () => {
    expect(
      mapTransactionError({ extras: { result_codes: { transaction: 'tx_brand_new' } } }),
    ).toBe('tx_brand_new');
  });

  it('maps the operation-level Horizon codes', () => {
    expect(mapTransactionError('op_underfunded')).toMatch(/balance/i);
    expect(mapTransactionError('op_bad_auth')).toMatch(/authorization/i);
    expect(mapTransactionError('tx_no_account')).toMatch(/fund/i);
  });

  it('returns the message of a Soroban RPC error', () => {
    expect(mapTransactionError({ error: { message: 'contract trapped' } })).toBe('contract trapped');
  });

  it('falls through to a top-level message field', () => {
    expect(mapTransactionError({ message: 'network down' })).toBe('network down');
  });

  it('returns the generic message when the payload has no recognised field', () => {
    expect(mapTransactionError({ unrelated: true })).toBe('Unknown transaction error');
  });

  it('returns the generic message for empty or non-object input', () => {
    expect(mapTransactionError(null)).toBe('Unknown transaction error');
    expect(mapTransactionError(undefined)).toBe('Unknown transaction error');
    expect(mapTransactionError('')).toBe('Unknown transaction error');
    expect(mapTransactionError(42)).toBe('Unknown transaction error');
  });
});

describe('assertValidTransactionXdr', () => {
  it('accepts padded and unpadded base64', () => {
    expect(() => assertValidTransactionXdr('QUJD')).not.toThrow();
    expect(() => assertValidTransactionXdr('QUI=')).not.toThrow();
  });

  it('rejects whitespace-only and non-string input', () => {
    expect(() => assertValidTransactionXdr('   ')).toThrow(MalformedTransactionError);
    expect(() => assertValidTransactionXdr(undefined as unknown as string)).toThrow(
      'must not be empty',
    );
  });
});

describe('signTransaction — wallet edge cases', () => {
  it('treats an empty signed result as a rejection', async () => {
    const adapter = wallet({ signTransaction: jest.fn().mockResolvedValue('') });
    await expect(signTransaction(SAMPLE_XDR, 'testnet', adapter)).rejects.toThrow(
      WalletRejectionError,
    );
  });

  it('rethrows non-Error rejections unchanged when they are not user rejections', async () => {
    const adapter = wallet({ signTransaction: jest.fn().mockRejectedValue('boom') });
    await expect(signTransaction(SAMPLE_XDR, 'testnet', adapter)).rejects.toBe('boom');
  });

  it('classifies a string rejection mentioning the user as a WalletRejectionError', async () => {
    const adapter = wallet({ signTransaction: jest.fn().mockRejectedValue('User cancelled') });
    await expect(signTransaction(SAMPLE_XDR, 'testnet', adapter)).rejects.toThrow(
      WalletRejectionError,
    );
  });

  it('refuses to sign when the wallet is disconnected', async () => {
    const adapter = wallet({ isConnected: jest.fn().mockResolvedValue(false) });
    await expect(signTransaction(SAMPLE_XDR, 'testnet', adapter)).rejects.toThrow(
      WalletNotConnectedError,
    );
    expect(adapter.signTransaction).not.toHaveBeenCalled();
  });
});

describe('getWalletPublicKey', () => {
  it('returns the key for a connected wallet', async () => {
    await expect(getWalletPublicKey(wallet())).resolves.toBe(VALID_PUBLIC_KEY);
  });

  it('rejects a key that is not a Stellar G-address', async () => {
    const adapter = wallet({ getPublicKey: jest.fn().mockResolvedValue('SNOTPUBLIC') });
    await expect(getWalletPublicKey(adapter)).rejects.toThrow('invalid public key');
  });

  it('rejects an empty key', async () => {
    const adapter = wallet({ getPublicKey: jest.fn().mockResolvedValue('') });
    await expect(getWalletPublicKey(adapter)).rejects.toThrow(WalletNotConnectedError);
  });
});

describe('submitTransaction — guards', () => {
  it('refuses an empty signed XDR without calling the network', async () => {
    const submit = submitter();
    await expect(submitTransaction('', submit)).rejects.toThrow(TransactionSubmitError);
    expect(submit.submitTransaction).not.toHaveBeenCalled();
  });
});

describe('signAndSubmitTransaction', () => {
  it('signs then submits, returning the confirmed result', async () => {
    const walletAdapter = wallet();
    const submit = submitter();

    const result = await signAndSubmitTransaction(SAMPLE_XDR, 'mainnet', walletAdapter, submit);

    expect(result).toEqual({ hash: 'h1', status: 'SUCCESS', ledger: 7 });
    expect(submit.submitTransaction).toHaveBeenCalledWith(SIGNED_XDR);
  });

  it('does not submit when the wallet rejects signing', async () => {
    const walletAdapter = wallet({
      signTransaction: jest.fn().mockRejectedValue(new Error('User rejected')),
    });
    const submit = submitter();

    await expect(
      signAndSubmitTransaction(SAMPLE_XDR, 'testnet', walletAdapter, submit),
    ).rejects.toThrow(WalletRejectionError);
    expect(submit.submitTransaction).not.toHaveBeenCalled();
  });
});
