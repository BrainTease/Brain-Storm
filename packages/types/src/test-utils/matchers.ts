/**
 * Custom matchers for Brain-Storm tests.
 *
 * Each matcher is a pure function returning `{ pass, message }`, so it can be
 * unit-tested without a test runner. Call {@link registerMatchers} to add them to
 * Jest's or Vitest's `expect`.
 */

export interface MatcherResult {
  pass: boolean;
  message: () => string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STELLAR_PUBLIC_KEY_PATTERN = /^G[A-Z2-7]{55}$/;
const ISO_8601_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

const describeValue = (value: unknown): string => (typeof value === 'string' ? `"${value}"` : String(value));

function check(received: unknown, pattern: RegExp, label: string, negated: boolean): MatcherResult {
  const pass = typeof received === 'string' && pattern.test(received);
  return {
    pass,
    message: () =>
      `expected ${describeValue(received)} ${negated ? 'not ' : ''}to be ${label}`,
  };
}

/** Passes for a canonical 8-4-4-4-12 hexadecimal UUID. */
export function toBeValidUuid(received: unknown): MatcherResult {
  return check(received, UUID_PATTERN, 'a valid UUID', false);
}

/** Passes for a Stellar account address (`G` followed by 55 base32 characters). */
export function toBeStellarPublicKey(received: unknown): MatcherResult {
  return check(received, STELLAR_PUBLIC_KEY_PATTERN, 'a Stellar public key', false);
}

/** Passes for an ISO-8601 date-time with an explicit offset, such as `2024-01-01T00:00:00Z`. */
export function toBeIsoDateTime(received: unknown): MatcherResult {
  const valid = typeof received === 'string' && ISO_8601_PATTERN.test(received) && !Number.isNaN(Date.parse(received));
  return {
    pass: valid,
    message: () => `expected ${describeValue(received)} to be an ISO-8601 date-time`,
  };
}

/** Passes for a `Bearer <token>` Authorization header value. */
export function toBeBearerAuthorization(received: unknown): MatcherResult {
  const valid = typeof received === 'string' && /^Bearer \S+$/.test(received);
  return {
    pass: valid,
    message: () => `expected ${describeValue(received)} to be a Bearer Authorization value`,
  };
}

export const customMatchers = {
  toBeValidUuid,
  toBeStellarPublicKey,
  toBeIsoDateTime,
  toBeBearerAuthorization,
};

/** Minimal shape of Jest's and Vitest's `expect` that {@link registerMatchers} needs. */
export interface ExpectLike {
  extend: (matchers: Record<string, (received: unknown) => MatcherResult>) => void;
}

/**
 * Adds every custom matcher to the given `expect` (`expect` from Jest or Vitest).
 *
 * @example
 * ```typescript
 * import { registerMatchers } from '@brain-storm/types/test-utils';
 * registerMatchers(expect);
 * expect(user.id).toBeValidUuid();
 * ```
 */
export function registerMatchers(expectLike: ExpectLike): void {
  expectLike.extend(
    Object.fromEntries(
      Object.entries(customMatchers).map(([name, matcher]) => [
        name,
        (received: unknown) => matcher(received),
      ]),
    ),
  );
}
