/**
 * Tests for the reusable Stellar mock servers — Issue #1683.
 *
 * Covers the three handler groups the issue requires:
 *  - accounts (Horizon loadAccount / submitTransaction)
 *  - transaction submit + polling (Soroban sendTransaction / getTransaction)
 *  - events and ledger state (Soroban getEvents / getLatestLedger)
 *
 * These tests also serve as executable documentation for the fixtures —
 * see src/test/MOCK_SERVERS.md for prose usage.
 */
import { FakeHorizonServer } from './mock-horizon-server';
import { FakeSorobanServer } from './mock-soroban-server';

// ── FakeHorizonServer — accounts & submit ────────────────────────────────────

describe('FakeHorizonServer — accounts handlers (#1683)', () => {
  let horizon: FakeHorizonServer;

  beforeEach(() => {
    horizon = new FakeHorizonServer();
  });

  it('loadAccount returns the registered fixture', async () => {
    const publicKey = 'GABCDEF123';
    horizon.setAccount(publicKey, { sequence: '42' });

    const account = await horizon.server.loadAccount(publicKey);
    expect(account.sequence).toBe('42');
    expect(account.accountId).toBe(publicKey);
    expect(account.balances).toEqual([]);
  });

  it('loadAccount throws with a 404-shaped error for unknown accounts', async () => {
    await expect(horizon.server.loadAccount('GUNKNOWN')).rejects.toThrow(/not found/i);
  });

  it('loadAccount throws the registered error when queued', async () => {
    horizon.setLoadAccountError('GFAIL', new Error('Horizon 503'));
    await expect(horizon.server.loadAccount('GFAIL')).rejects.toThrow('Horizon 503');
  });

  it('submitTransaction returns the queued result in order', async () => {
    horizon.setSubmitResults([
      { hash: 'TX_FIRST', ledger: 1 },
      { hash: 'TX_SECOND', ledger: 2 },
    ]);

    await expect(horizon.server.submitTransaction({} as any)).resolves.toMatchObject({
      hash: 'TX_FIRST',
    });
    await expect(horizon.server.submitTransaction({} as any)).resolves.toMatchObject({
      hash: 'TX_SECOND',
    });
  });

  it('submitTransaction throws when a queued error is present', async () => {
    horizon.setSubmitError(new Error('tx_failed'));
    await expect(horizon.server.submitTransaction({} as any)).rejects.toThrow('tx_failed');
  });

  it('records submitted transactions for assertions', async () => {
    const tx = { xdr: 'AAAA' };
    await horizon.server.submitTransaction(tx as any);
    expect(horizon.getSubmittedTransactions()).toContain(tx);
    expect(horizon.getSubmitCount()).toBeGreaterThan(0);
  });

  it('reset clears fixtures and counters', async () => {
    horizon.setAccount('GRES', {});
    await horizon.server.submitTransaction({} as any);
    horizon.reset();

    await expect(horizon.server.loadAccount('GRES')).rejects.toThrow();
    expect(horizon.getSubmitCount()).toBe(0);
  });
});

// ── FakeSorobanServer — events & ledger state ────────────────────────────────

describe('FakeSorobanServer — events and ledger handlers (#1683)', () => {
  let soroban: FakeSorobanServer;

  beforeEach(() => {
    soroban = new FakeSorobanServer();
  });

  it('getLatestLedger returns the configured sequence', async () => {
    soroban.setLatestLedger(12345);
    await expect(soroban.server.getLatestLedger()).resolves.toEqual({ sequence: 12345 });
    expect(soroban.getLedgerCallCount()).toBe(1);
  });

  it('getLatestLedger throws when an outage is simulated', async () => {
    soroban.setLatestLedgerError();
    await expect(soroban.server.getLatestLedger()).rejects.toThrow(/unreachable/i);
  });

  it('getEvents returns registered fixtures with the latest ledger', async () => {
    const analytics = soroban.makeEvent('analytics', 'completed', {
      student: 'GSTUDENT',
      course: 'course-1',
    });
    const transfer = soroban.makeEvent('token', 'transfer', { to: 'GRECIPIENT' });
    soroban.setEvents([analytics, transfer]);
    soroban.setLatestLedger(999);

    const res = await soroban.server.getEvents({ startLedger: 1 });
    expect(res.events).toHaveLength(2);
    expect(res.latestLedger).toBe(999);

    // Topic decoding matches the shape the indexer consumes.
    expect(res.events[0].topic[0].value.toString()).toBe('analytics');
    expect(res.events[0].topic[1].value.toString()).toBe('completed');
    expect(res.events[1].value.value()).toEqual({ to: 'GRECIPIENT' });
    expect(soroban.getEventsCallCount()).toBe(1);
  });

  it('makeEvent produces stable, distinct ids per event', () => {
    const a = soroban.makeEvent('analytics', 'completed');
    const b = soroban.makeEvent('analytics', 'completed');
    expect(a.id).not.toBe(b.id);
  });

  it('getEvents returns an empty list by default', async () => {
    const res = await soroban.server.getEvents({});
    expect(res.events).toEqual([]);
  });
});

// ── FakeSorobanServer — simulation & submit handlers ──────────────────────────

describe('FakeSorobanServer — simulation and submit handlers (#1683)', () => {
  let soroban: FakeSorobanServer;

  beforeEach(() => {
    soroban = new FakeSorobanServer();
  });

  it('simulateTransaction returns the default success envelope', async () => {
    await expect(soroban.server.simulateTransaction({} as any)).resolves.toEqual({ ok: true });
    expect(soroban.getSimulationCallCount()).toBe(1);
  });

  it('simulateTransaction pops queued results in order', async () => {
    soroban.queueSimulationResults([
      { ok: false, error: 'host function trapped' },
      { ok: true, retval: 42 },
    ]);

    await expect(soroban.server.simulateTransaction({} as any)).resolves.toMatchObject({
      ok: false,
    });
    await expect(soroban.server.simulateTransaction({} as any)).resolves.toMatchObject({
      retval: 42,
    });
    // Falls through to the default once the queue is empty.
    await expect(soroban.server.simulateTransaction({} as any)).resolves.toEqual({ ok: true });
  });

  it('simulateTransaction throws when an error is queued', async () => {
    soroban.queueSimulationError(new Error('rpc timeout'));
    await expect(soroban.server.simulateTransaction({} as any)).rejects.toThrow('rpc timeout');
  });

  it('sendTransaction returns the default PENDING envelope', async () => {
    await expect(soroban.server.sendTransaction({} as any)).resolves.toMatchObject({
      status: 'PENDING',
    });
    expect(soroban.getSubmitCallCount()).toBe(1);
  });

  it('sendTransaction returns a queued ERROR envelope', async () => {
    soroban.queueSubmitError({ code: 'tx_failed' });
    const res = await soroban.server.sendTransaction({} as any);
    expect(res.status).toBe('ERROR');
    expect(res.errorResult).toEqual({ code: 'tx_failed' });
  });

  it('getTransaction walks the registered polling sequence and sticks on the terminal status', async () => {
    const hash = 'SOROBAN_HASH_1';
    soroban.setTransactionStatuses(hash, ['NOT_FOUND', 'PENDING', 'SUCCESS']);

    await expect(soroban.server.getTransaction(hash)).resolves.toMatchObject({
      status: 'NOT_FOUND',
    });
    await expect(soroban.server.getTransaction(hash)).resolves.toMatchObject({
      status: 'PENDING',
    });
    await expect(soroban.server.getTransaction(hash)).resolves.toMatchObject({
      status: 'SUCCESS',
    });
    // Terminal status is sticky for further polls.
    await expect(soroban.server.getTransaction(hash)).resolves.toMatchObject({
      status: 'SUCCESS',
    });
  });

  it('getTransaction surfaces FAILED terminal status', async () => {
    soroban.setTransactionStatuses('SOROBAN_HASH_2', ['FAILED']);
    await expect(soroban.server.getTransaction('SOROBAN_HASH_2')).resolves.toMatchObject({
      status: 'FAILED',
    });
  });

  it('getTransaction returns NOT_FOUND for unknown hashes', async () => {
    await expect(soroban.server.getTransaction('UNKNOWN')).resolves.toMatchObject({
      status: 'NOT_FOUND',
    });
  });

  it('reset clears fixtures and counters', async () => {
    soroban.setLatestLedger(5);
    soroban.setEvents([soroban.makeEvent('token', 'transfer')]);
    await soroban.server.sendTransaction({} as any);
    soroban.reset();

    await expect(soroban.server.getLatestLedger()).resolves.toEqual({ sequence: 0 });
    expect((await soroban.server.getEvents({})).events).toEqual([]);
    expect(soroban.getSubmitCallCount()).toBe(0);
  });
});
