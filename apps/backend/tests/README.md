# Backend tests — shared factories, fixtures and mocks

This directory holds the backend's cross-suite test infrastructure: shared data
factories, composite fixtures, integration suites and migration round-trips.
Documented here per issue #1684 so new suites reuse these building blocks
instead of hand-rolling inline literals.

## Directory layout

| Path | Purpose |
|---|---|
| `factories/index.ts` | Barrel re-exporting every shared factory from `@brain-storm/types/test-utils` |
| `fixtures/credential-issuance.ts` | Composite credential-issuance fixture (repository + service + controller doubles) |
| `integration/` | Contract, credential and HTTP-flow integration suites |
| `migrations/` | Migration up/down/reapply round-trip suites (run via `npm run test:migrations`) |
| `test-data.seeder.ts` | TestDataSeeder — bulk-seed users, courses, enrollments, credentials, progress |

## Shared factories

All factories live in the canonical monorepo module
`packages/types/src/test-utils` (see its README for the full table). This
package's `tests/factories/index.ts` barrel re-exports them for backend use:

```ts
import {
  UserFactory,
  CourseFactory,
  EnrollmentFactory,
  QuizFactory,
  CredentialFactory,
  ProgressFactory,
  PaymentFactory,
} from './factories';
// equivalently: from '@brain-storm/types/test-utils'
```

| Factory | Shape | Key defaults |
|---|---|---|
| `UserFactory` | `TestUser` | role `student`, unique email/name/username/password |
| `CourseFactory` | `TestCourse` | status `published`, published `true`, unique title/instructor |
| `EnrollmentFactory` | `TestEnrollment` | status `active`, progress 0–100, `completedAt: null` |
| `QuizFactory` | `TestQuiz` | questions 5–20, passingScore 70 |
| `CredentialFactory` | `TestCredential` | status `issued`, unique `txHash`, recent `issuedAt` |
| `ProgressFactory` | `TestProgress` | `progressPct` 0–100, `completed` when 100, `txHash` when > 0 |
| `PaymentFactory` | `TestPayment` | status `completed`, provider `stripe`, unique session id |

Every factory exposes `create(overrides)` and `createMany(count, overrides)`.

### Usage conventions

1. **Pin what you assert** — override exactly the fields a test asserts on
   (`UserFactory.create({ role: 'admin' })`) and let the rest randomise.
2. **Keep relationships explicit** — pass the same `userId`/`courseId` to
   sibling factories rather than letting each mint independent ids.
3. **Never inline literals** — replace `{ id: '1', email: 'a@b.c' } as User`
   with `UserFactory.create({ id: '1', email: 'a@b.c' })`.

### Where inline fixtures were replaced (#1684)

| Site | Before | After |
|---|---|---|
| `tests/fixtures/credential-issuance.ts` | inline `course` object literal; hand-built credential record inside the repository `save` mock | `CourseFactory.create({ id, title })` via `makeFixtureCourse()`; `CredentialFactory.create(...)` via `makeFixtureCredential()` supplying courseName, status and txHash fallback |
| `src/test/http-fixtures.ts` (`generateTestUser`) | inline email/name/role literal with timestamp email | derives unique email/names/role from `UserFactory.create()`; only the HTTP password policy stays pinned |
| `tests/test-data.seeder.ts` | users/courses/enrollments only | added `seedCredentials` / `seedProgress` built on `CredentialFactory` / `ProgressFactory` |

Static identity fixtures (`testUsers`, `validRegistrationData`) intentionally
remain literals: those suites assert on fixed addresses/emails, which is
exactly what "pin what you assert" means.

## Stellar mock servers

Reusable Horizon and Soroban RPC doubles (accounts, tx submit, events) live in
`src/test/mock-horizon-server.ts` and `src/test/mock-soroban-server.ts`, with
executable examples in `src/test/stellar-mocks.spec.ts`. See
`src/test/MOCK_SERVERS.md` for full usage and conventions.

## Running the suites

```bash
npm run test:unit          # src/**/*.spec.ts — includes factories + stellar mocks specs
npm run test:integration   # src/**/*.integration-spec.ts
npm run test:migrations    # tests/migrations round-trips
```
