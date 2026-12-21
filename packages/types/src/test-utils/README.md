# Shared Test Factories

This directory provides shared test factory helpers for the Brain-Storm monorepo, closing #1031.

## Available Factories

| Factory                    | Interface           | Purpose                                                   |
| -------------------------- | ------------------- | --------------------------------------------------------- |
| `UserFactory`              | `TestUser`          | Create test user objects with role, email, name           |
| `CourseFactory`            | `TestCourse`        | Create test course objects with status, instructor        |
| `EnrollmentFactory`        | `TestEnrollment`    | Create test enrollment objects with progress, status      |
| `QuizFactory`              | `TestQuiz`          | Create test quiz objects with questions, passing score    |
| `CredentialFactory`        | `TestCredential`    | Create test credential/certificate objects with txHash    |
| `ProgressFactory`          | `TestProgress`      | Create test progress objects with completion percentage   |
| `PaymentFactory`           | `TestPayment`       | Create test payment objects with amount, provider, status |
| `StellarBalanceFactory`    | `StellarBalance`    | Create Stellar account balance fixtures                   |
| `OnChainCredentialFactory` | `OnChainCredential` | Create on-chain credential fixtures                       |

## Usage

```typescript
import {
  UserFactory,
  CourseFactory,
  EnrollmentFactory,
  CredentialFactory,
  ProgressFactory,
  PaymentFactory,
} from '@brain-storm/types/test-utils';

// Create a single object with defaults
const user = UserFactory.create();

// Create with overrides
const admin = UserFactory.create({ role: 'admin', email: 'admin@example.com' });
const draft = CourseFactory.create({ status: 'draft', published: false });
const completed = ProgressFactory.create({ progressPct: 100, completed: true });

// Create multiple objects
const students = UserFactory.createMany(10, { role: 'student' });
const courses = CourseFactory.createMany(5);

// Cross-entity relationships
const userId = 'user-123';
const courseId = 'course-456';
const enrollment = EnrollmentFactory.create({ userId, courseId, progress: 75 });
const progress = ProgressFactory.create({ userId, courseId, progressPct: 75 });
const credential = CredentialFactory.create({ userId, courseId, status: 'pending' });
const payment = PaymentFactory.create({ userId, courseId, amount: 4999 });
```

Stellar fixtures are also available for wallet and credential tests:

```typescript
import { OnChainCredentialFactory, StellarBalanceFactory } from '@brain-storm/types/test-utils';

const balance = StellarBalanceFactory.create({ asset_type: 'credit_alphanum4', asset_code: 'BST' });
const credential = OnChainCredentialFactory.create({ courseId: 'course-456' });
```

## Conventions

1. **Use overrides for specific values** — Don't rely on random defaults for assertions. Override fields you need to assert on.

2. **Keep relationships explicit** — When testing related entities, pass the same `userId`/`courseId` to multiple factories rather than letting them generate independent IDs.

3. **Don't mutate factory output** — Each call returns an independent object. Mutations won't affect other objects.

4. **Prefer factories over inline objects** — Replace inline test data like `{ id: '1', email: 'test@example.com' } as User` with `UserFactory.create({ id: '1', email: 'test@example.com' })`.

## Deterministic time and randomness (`#1531`)

`@brain-storm/types/test-utils` also exports framework-agnostic helpers so a
suite never has to read the wall clock or call `Math.random` directly:

```typescript
import {
  FakeClock,
  SeededRandom,
  installDeterminism,
  withDeterminism,
} from '@brain-storm/types/test-utils';

const harness = installDeterminism({ now: '2024-01-01T00:00:00Z', seed: 42 });
try {
  harness.clock.advance(60_000); // deterministic time
  const value = harness.random.int(1, 6); // deterministic randomness
} finally {
  harness.restore();
}
```

| Helper                                     | Purpose                                                     |
| ------------------------------------------ | ----------------------------------------------------------- |
| `FakeClock`                                | Manually advanced clock (`now`, `advance`, `set`, `toDate`) |
| `installFrozenDate` / `withFakeClock`      | Freeze `Date` and `Date.now`                                |
| `SeededRandom`                             | Seedable `next`, `int`, `bool`, `pick`, `shuffle`, `fork`   |
| `installSeededRandom` / `withSeededRandom` | Seed `Math.random`                                          |
| `installDeterminism` / `withDeterminism`   | Both at once, with a single `restore()`                     |

Playwright uses `apps/frontend/e2e/fixtures/determinism.ts`; Soroban contract
tests use `contracts/integration/tests/determinism.rs`. See the "Deterministic
tests" section of `CONTRIBUTING.md` for examples and commands.

## Auth, API-call and custom-matcher helpers (#1695)

These helpers replace hand-rolled token strings, `fetch` mocks and ad-hoc `expect`
checks that were repeated across suites.

### Auth helpers (`auth.ts`)

```typescript
import { createTestAuthSession, createTestJwt, decodeTestJwt, bearerHeaders } from '@brain-storm/types/test-utils';

const session = createTestAuthSession({ role: 'instructor' });
// session.user, session.accessToken, session.refreshToken, session.headers

const token = createTestJwt({ sub: 'user-1', role: 'admin' });
decodeTestJwt(token).role; // 'admin'
bearerHeaders(token); // { Authorization: 'Bearer ...' }
```

Tokens are JWT-shaped but **unsigned** (`alg: none`, signature `test-unsigned`). Never
pass them to a real verifier and never use them outside tests.

| Helper | Purpose |
|--------|---------|
| `createTestJwt(claims)` | Unsigned token. `iat` defaults to now and `exp` to one hour later. |
| `decodeTestJwt(token)` | Reads the payload of a token built by `createTestJwt`. |
| `bearerHeaders(token)` | `{ Authorization: 'Bearer <token>' }` |
| `createTestAuthSession({ role? })` | A `TestUser` plus access (1 h) and refresh (30 d) tokens. |

### API-call helpers (`api.ts`)

```typescript
import { createTestFetch, createTestApiClient, jsonResponse, errorResponse } from '@brain-storm/types/test-utils';

const fake = createTestFetch([jsonResponse({ id: 'c1' }), errorResponse(404, 'Course not found')]);
const client = createTestApiClient({ baseURL: 'https://api.test', token: 'tok', fetch: fake.fetch });

await client.get('/v1/courses/c1');                  // resolves with { id: 'c1' }
await client.get('/v1/courses/missing').catch(() => {}); // throws, error.statusCode === 404

fake.requests[0]; // { url, method, headers, body } for every call
```

| Helper | Purpose |
|--------|---------|
| `jsonResponse(body, status?, statusText?)` | Successful response double. |
| `errorResponse(status, message, statusText?)` | Error response double with a standard `{ statusCode, message }` body. |
| `createTestFetch(responses)` | `fetch` double that answers in order and records every request. It rejects when the queue is empty. |
| `createTestApiClient({ baseURL, token?, fetch })` | JSON client that adds the bearer token and throws errors carrying `statusCode`. |

### Custom matchers (`matchers.ts`)

| Matcher | Passes when |
|---------|-------------|
| `toBeValidUuid` | the value is a canonical 8-4-4-4-12 UUID |
| `toBeStellarPublicKey` | the value is a `G…` account address (56 characters) |
| `toBeIsoDateTime` | the value is an ISO-8601 date-time with an offset |
| `toBeBearerAuthorization` | the value is `Bearer <token>` |

Each matcher is a pure function returning `{ pass, message }`. Register them with
`registerMatchers(expect)` in Jest or Vitest:

```typescript
import { registerMatchers } from '@brain-storm/types/test-utils';

beforeAll(() => registerMatchers(expect));

expect(user.id).toBeValidUuid();
expect(wallet.publicKey).toBeStellarPublicKey();
```

Add the matcher's TypeScript signature to your test setup file if your editor does not
pick it up. The matchers are not declared globally, so the package does not force a runner
type onto consumers.

## Adding New Factories

To add a new factory:

1. Define the interface in `packages/types/src/test-utils/index.ts`
2. Create a factory class with `create()` and `createMany()` methods
3. Accept `Partial<T>` overrides with sensible defaults
4. Add tests in `factories.test.ts`
5. Export from the index
