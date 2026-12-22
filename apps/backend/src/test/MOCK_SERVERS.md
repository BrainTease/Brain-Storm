# Mock Stellar servers for tests — issue #1683

The backend ships two reusable, fixture-based doubles for the Stellar network so
unit and integration suites never depend on Horizon or Soroban RPC availability.
They play the same role msw/nock handlers play for HTTP APIs: deterministic,
queueable responses plus call counters for assertions.

| Server | File | Stands in for |
|---|---|---|
| `FakeHorizonServer` | `src/test/mock-horizon-server.ts` | `@stellar/stellar-sdk` `Horizon.Server` (accounts, transaction submit/lookup) |
| `FakeSorobanServer` | `src/test/mock-soroban-server.ts` | `@stellar/stellar-sdk` `rpc.Server` (ledger state, events, simulation, submit + polling) |

Both are plain classes with a `.server` property you can hand to any consumer
that expects the real SDK object, and both expose `jest.fn()` mocks underneath,
so `.mock.calls` inspection works out of the box.

## Coverage matrix

| Concern | Handler | Where |
|---|---|---|
| Accounts | `loadAccount` fixture / 404 / queued error | FakeHorizonServer |
| Tx submit | `submitTransaction` queued results, queued errors, submitted-tx ledger | FakeHorizonServer |
| Ledger state | `getLatestLedger` sequence + outage mode | FakeSorobanServer |
| Events | `getEvents` fixtures with decodable `topic`/`value`, event builder | FakeSorobanServer |
| Simulation | `simulateTransaction` default/queued/throwing results | FakeSorobanServer |
| Submit + poll | `sendTransaction` envelopes, `getTransaction` NOT_FOUND → PENDING → SUCCESS/FAILED sticky sequence | FakeSorobanServer |

`src/test/stellar-mocks.spec.ts` exercises every handler above and doubles as
executable documentation.

## FakeHorizonServer usage

```ts
import { FakeHorizonServer } from '../test/mock-horizon-server';

const horizon = new FakeHorizonServer();

// Accounts
horizon.setAccount('GABC...', { sequence: '42', balances: [...] });
horizon.setLoadAccountError('GFAIL', new Error('Horizon 503'));

// Submit
horizon.setSubmitResult({ hash: 'TX1', ledger: 12 });
horizon.setSubmitError(new Error('tx_failed'));

// Assertions
horizon.getSubmittedTransactions(); // XDRs/objects passed to submit
horizon.getSubmitCount();
horizon.reset();                     // beforeEach
```

Wire it into a Nest testing module by overriding the provider that wraps the
SDK (see `src/test/fixtures/mock-stellar-service.ts` for the service-level
variant), or pass `horizon.server` wherever a `Horizon.Server` is expected.

## FakeSorobanServer usage

```ts
import { FakeSorobanServer } from '../test/mock-soroban-server';

const soroban = new FakeSorobanServer();

// Ledger + events
soroban.setLatestLedger(12345);
soroban.setEvents([
  soroban.makeEvent('analytics', 'completed', { student: 'GSTUDENT', course: 'c1' }),
  soroban.makeEvent('token', 'transfer', { to: 'GRECIPIENT' }),
]);
soroban.setLatestLedgerError(); // outage simulation

// Simulation
soroban.setDefaultSimulationResult({ ok: true });
soroban.queueSimulationResults([{ ok: false, error: 'trapped' }]);
soroban.queueSimulationError(new Error('rpc timeout'));

// Submit + polling
soroban.queueSubmitResult({ status: 'PENDING', hash: 'TX1' });
soroban.queueSubmitError({ code: 'tx_failed' });
soroban.setTransactionStatuses('TX1', ['NOT_FOUND', 'PENDING', 'SUCCESS']);

// Assertions
soroban.getEventsCallCount();
soroban.getSubmitCallCount();
soroban.getSimulationCallCount();
soroban.getLedgerCallCount();
soroban.reset();
```

For the indexer path specifically, stub the shared SDK entry point so
`createSorobanServer()` returns the fake:

```ts
{ provide: StellarSdkService, useValue: { createSorobanServer: () => soroban.server } }
```

## Conventions

1. **Register fixtures in `beforeEach`, reset after** — call `.reset()` at the
   start of each test so queued results never leak between cases.
2. **Queue errors explicitly** — the fakes never throw unless a test registers
   a failure, keeping happy-path specs noise-free.
3. **Assert via counters** — prefer `get*CallCount()` / `.mock.calls` over
   spying on consumers.
4. **Terminal statuses are sticky** — `getTransaction` keeps returning the last
   registered status so polling loops can be asserted with repeated calls.
