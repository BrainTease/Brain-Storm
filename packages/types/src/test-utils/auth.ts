/**
 * Auth helpers for tests.
 *
 * Tokens produced here are shaped like JWTs (`header.payload.signature`) but are
 * **not signed** and must never be accepted by a real verifier. Use them to
 * exercise code that only decodes or forwards tokens; for signature checks, use
 * the backend's own test signing key.
 */
import { UserFactory, type TestUser, type UserRole } from './index';

export interface TestJwtClaims {
  sub?: string;
  role?: UserRole;
  exp?: number;
  iat?: number;
  [claim: string]: unknown;
}

/** Refresh tokens are long-lived; access tokens use the one-hour default. */
const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 3600;

/** Fixed signature segment: makes it obvious in logs that the token is a test double. */
const UNSIGNED_SIGNATURE = 'test-unsigned';

function base64UrlEncode(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8')
    .toString('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(segment: string): unknown {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(Buffer.from(base64, 'base64').toString('utf8')) as unknown;
}

/**
 * Builds an unsigned JWT-shaped token.
 *
 * @param claims - Payload claims. `iat` defaults to the current time in seconds and
 * `exp` defaults to one hour later, unless the caller pins them.
 */
export function createTestJwt(claims: TestJwtClaims = {}): string {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = { iat: issuedAt, exp: issuedAt + 3600, ...claims };
  const header = { alg: 'none', typ: 'JWT' };
  return `${base64UrlEncode(header)}.${base64UrlEncode(payload)}.${UNSIGNED_SIGNATURE}`;
}

/**
 * Decodes the payload of a token built by {@link createTestJwt}.
 *
 * @throws {Error} when the token does not have three segments or the payload is not JSON.
 */
export function decodeTestJwt(token: string): TestJwtClaims {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('decodeTestJwt: expected a three-segment token');
  }
  const claims = base64UrlDecode(parts[1] ?? '');
  if (typeof claims !== 'object' || claims === null) {
    throw new Error('decodeTestJwt: payload is not an object');
  }
  return claims as TestJwtClaims;
}

/** Returns the `Authorization` header for a bearer token. */
export function bearerHeaders(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

export interface TestAuthSession {
  user: TestUser;
  accessToken: string;
  refreshToken: string;
  headers: { Authorization: string };
}

/**
 * Creates a user plus matching access and refresh tokens, for tests that need an
 * authenticated caller. The access token carries `sub` and `role` claims.
 */
export function createTestAuthSession(overrides: { role?: UserRole } = {}): TestAuthSession {
  const user = UserFactory.create(overrides.role ? { role: overrides.role } : {});
  const accessToken = createTestJwt({ sub: user.id, role: user.role, typ: 'access' });
  const issuedAt = Math.floor(Date.now() / 1000);
  const refreshToken = createTestJwt({
    sub: user.id,
    role: user.role,
    typ: 'refresh',
    iat: issuedAt,
    exp: issuedAt + REFRESH_TOKEN_TTL_SECONDS,
  });
  return {
    user,
    accessToken,
    refreshToken,
    headers: bearerHeaders(accessToken),
  };
}
