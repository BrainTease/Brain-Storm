/**
 * FakeSorobanServer — Issue #1683
 *
 * A reusable fake Soroban RPC server for unit and integration tests, the
 * Soroban counterpart to `mock-horizon-server.ts` (FakeHorizonServer).
 *
 * Covers the three handler groups the issue calls out:
 *  - accounts / ledger state (`getLatestLedger`)
 *  - transaction submit (`sendTransaction`, `getTransaction` polling)
 *  - events (`getEvents`) and simulation (`simulateTransaction`)
 *
 * Usage:
 *
 *   import { FakeSorobanServer } from '../test/mock-soroban-server';
 *
 *   const rpcServer = new FakeSorobanServer();
 *   rpcServer.setLatestLedger(12345);
 *   rpcServer.setEvents([rpcServer.makeEvent('analytics', 'completed')]);
 *   rpcServer.queueSubmitResult({ status: 'PENDING', hash: 'TX1' });
 *
 *   // As a Nest provider override, or directly as the `rpc.Server` double:
 *   const stellarIndexer = new StellarIndexerService(config, cache, dispatcher,
 *     new StellarSdkServiceStub(rpcServer.server));
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

/** A single Soroban contract event fixture, shaped like rpc.Api.EventResponse. */
export interface SorobanEventFixture {
  id: string;
  topic: Array<{ value: { toString: () => string } }>;
  value: { value: () => any };
}

/** Result envelope returned by `sendTransaction`. */
export interface SubmitResultFixture {
  status: 'PENDING' | 'ERROR' | 'DUPLICATE';
  hash: string;
  errorResult?: unknown;
}

/** Status envelope returned by `getTransaction` polling. */
export interface TransactionStatusFixture {
  status: 'NOT_FOUND' | 'PENDING' | 'SUCCESS' | 'FAILED';
  hash: string;
}

/** Simulation envelope returned by `simulateTransaction`. */
export interface SimulationResultFixture {
  ok: boolean;
  retval?: any;
  error?: string;
  minResourceFee?: string;
}

/**
 * Reusable fake Soroban RPC server.
 *
 * Wraps a plain object whose method signatures match the subset of the
 * `@stellar/stellar-sdk` `rpc.Server` API surface used by the backend:
 * getEvents, getLatestLedger, simulateTransaction, sendTransaction,
 * getTransaction. Tests register fixture responses and the fake returns them
 * deterministically, with call counters for assertions.
 */
export class FakeSorobanServer {
  /** The mock object that quacks like an `rpc.Server`. */
  readonly server: any;

  private latestLedger: { sequence: number } = { sequence: 0 };
  private events: SorobanEventFixture[] = [];
  private simulations: SimulationResultFixture[] = [];
  private simulationDefaults: SimulationResultFixture = { ok: true };
  private simulationErrors: Error[] = [];
  private submitResults: SubmitResultFixture[] = [];
  private submitDefault: SubmitResultFixture = { status: 'PENDING', hash: 'FAKE_SOROBAN_TX' };
  private txStatuses = new Map<string, TransactionStatusFixture[]>();

  // ── Fixture builders ─────────────────────────────────────────────────────

  /** Convenience builder matching the event shape the indexer consumes. */
  makeEvent(contractType: string, eventName: string, value: any = {}): SorobanEventFixture {
    return {
      id: `event-${contractType}-${eventName}-${this.events.length + 1}`,
      topic: [
        { value: { toString: () => contractType } },
        { value: { toString: () => eventName } },
      ],
      value: { value: () => value },
    };
  }

  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;

    this.server = {
      getLatestLedger: jest.fn(async () => {
        if (self.latestLedger.sequence < 0) {
          throw new Error('RPC unreachable');
        }
        return self.latestLedger;
      }),

      getEvents: jest.fn(async (_request: any) => ({
        events: self.events,
        latestLedger: self.latestLedger.sequence,
      })),

      simulateTransaction: jest.fn(async (_tx: any) => {
        if (self.simulationErrors.length > 0) {
          throw self.simulationErrors.shift();
        }
        if (self.simulations.length > 0) {
          return self.simulations.shift();
        }
        return self.simulationDefaults;
      }),

      sendTransaction: jest.fn(async (_tx: any) => {
        if (self.submitResults.length > 0) {
          return self.submitResults.shift();
        }
        return self.submitDefault;
      }),

      getTransaction: jest.fn(async (hash: string) => {
        const queue = self.txStatuses.get(hash);
        if (queue && queue.length > 0) {
          // Leave the terminal status in place once reached so repeated
          // polling within the same test is idempotent.
          const status = queue.length > 1 ? queue.shift()! : queue[0];
          return status;
        }
        return { status: 'NOT_FOUND', hash };
      }),
    };
  }

  // ── Fixture registration ──────────────────────────────────────────────────

  /** Set the latest ledger sequence returned by `getLatestLedger`. */
  setLatestLedger(sequence: number): void {
    this.latestLedger = { sequence };
  }

  /** Make `getLatestLedger` throw (outage simulation). */
  setLatestLedgerError(): void {
    this.latestLedger = { sequence: -1 };
  }

  /** Register the event list returned by `getEvents`. */
  setEvents(events: SorobanEventFixture[]): void {
    this.events = [...events];
  }

  /** Queue specific simulation results in order. */
  queueSimulationResults(results: SimulationResultFixture[]): void {
    this.simulations = [...results];
  }

  /** Set the simulation result used when no queued results remain. */
  setDefaultSimulationResult(result: SimulationResultFixture): void {
    this.simulationDefaults = result;
  }

  /** Make the next `simulateTransaction` call throw. */
  queueSimulationError(error: Error): void {
    this.simulationErrors.push(error);
  }

  /** Queue specific submit results in order (each call pops the next one). */
  queueSubmitResults(results: SubmitResultFixture[]): void {
    this.submitResults = [...results];
  }

  /** Queue a single submit result (shorthand). */
  queueSubmitResult(result: SubmitResultFixture): void {
    this.queueSubmitResults([result]);
  }

  /** Make the next submit return an ERROR envelope. */
  queueSubmitError(detail: unknown): void {
    this.queueSubmitResult({
      status: 'ERROR',
      hash: 'FAKE_SOROBAN_TX',
      errorResult: detail,
    });
  }

  /**
   * Register the polling sequence for a transaction hash. The final status
   * stays sticky for any further polls of the same hash.
   */
  setTransactionStatuses(hash: string, statuses: TransactionStatusFixture['status'][]): void {
    this.txStatuses.set(
      hash,
      statuses.map((status, i) => ({ status, hash, errorResult: status === 'FAILED' ? i : undefined }) as TransactionStatusFixture)
    );
  }

  // ── Assertion helpers ────────────────────────────────────────────────────

  /** Number of times `getEvents` was called. */
  getEventsCallCount(): number {
    return (this.server.getEvents as any).mock.calls.length;
  }

  /** Number of times `sendTransaction` was called. */
  getSubmitCallCount(): number {
    return (this.server.sendTransaction as any).mock.calls.length;
  }

  /** Number of times `simulateTransaction` was called. */
  getSimulationCallCount(): number {
    return (this.server.simulateTransaction as any).mock.calls.length;
  }

  /** Number of times `getLatestLedger` was called. */
  getLedgerCallCount(): number {
    return (this.server.getLatestLedger as any).mock.calls.length;
  }

  /** Reset all fixtures and counters (use in `beforeEach`). */
  reset(): void {
    this.latestLedger = { sequence: 0 };
    this.events = [];
    this.simulations = [];
    this.simulationDefaults = { ok: true };
    this.simulationErrors = [];
    this.submitResults = [];
    this.submitDefault = { status: 'PENDING', hash: 'FAKE_SOROBAN_TX' };
    this.txStatuses.clear();

    this.server.getLatestLedger.mockClear();
    this.server.getEvents.mockClear();
    this.server.simulateTransaction.mockClear();
    this.server.sendTransaction.mockClear();
    this.server.getTransaction.mockClear();
  }
}
