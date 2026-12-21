import {
  bearerHeaders,
  createTestApiClient,
  createTestAuthSession,
  createTestFetch,
  createTestJwt,
  decodeTestJwt,
  errorResponse,
  jsonResponse,
  registerMatchers,
  toBeBearerAuthorization,
  toBeIsoDateTime,
  toBeStellarPublicKey,
  toBeValidUuid,
} from './index';

/** Awaits a promise that must reject and returns the rejection reason. */
async function captureError(promise: Promise<unknown>): Promise<Error & { statusCode: number }> {
  try {
    await promise;
  } catch (e) {
    return e as Error & { statusCode: number };
  }
  throw new Error('expected the promise to reject');
}

describe('auth helpers', () => {
  it('creates a three-segment token whose claims round-trip', () => {
    const token = createTestJwt({ sub: 'user-1', role: 'admin' });

    expect(token.split('.')).toHaveLength(3);
    expect(decodeTestJwt(token)).toMatchObject({ sub: 'user-1', role: 'admin' });
  });

  it('sets iat and a one-hour exp by default, and honours pinned values', () => {
    const now = Math.floor(Date.now() / 1000);
    const defaults = decodeTestJwt(createTestJwt());
    expect(defaults.exp).toBeGreaterThanOrEqual(now + 3600 - 2);
    expect(defaults.exp! - defaults.iat!).toBe(3600);

    const pinned = decodeTestJwt(createTestJwt({ iat: 100, exp: 200 }));
    expect(pinned).toMatchObject({ iat: 100, exp: 200 });
  });

  it('marks the signature as unsigned', () => {
    expect(createTestJwt().endsWith('.test-unsigned')).toBe(true);
  });

  it('rejects tokens that are not three segments', () => {
    expect(() => decodeTestJwt('only.two')).toThrow('three-segment');
  });

  it('rejects a payload that is not a JSON object', () => {
    const header = Buffer.from('{}').toString('base64url');
    const payload = Buffer.from('"just a string"').toString('base64url');
    expect(() => decodeTestJwt(`${header}.${payload}.sig`)).toThrow('not an object');
  });

  it('builds a bearer header', () => {
    expect(bearerHeaders('abc')).toEqual({ Authorization: 'Bearer abc' });
  });

  it('creates an authenticated session whose tokens belong to the same user', () => {
    const session = createTestAuthSession({ role: 'instructor' });

    expect(session.user.role).toBe('instructor');
    expect(decodeTestJwt(session.accessToken)).toMatchObject({ sub: session.user.id, role: 'instructor', typ: 'access' });
    expect(decodeTestJwt(session.refreshToken)).toMatchObject({ sub: session.user.id, typ: 'refresh' });
    const refresh = decodeTestJwt(session.refreshToken);
    expect(refresh.exp! - refresh.iat!).toBe(30 * 24 * 3600);
    expect(session.headers).toEqual({ Authorization: `Bearer ${session.accessToken}` });
  });

  it('defaults the session user role when none is given', () => {
    expect(createTestAuthSession().user.role).toBeDefined();
  });
});

describe('API-call helpers', () => {
  it('builds success and error response doubles', async () => {
    const ok = jsonResponse({ id: 1 }, 201, 'Created');
    expect(ok.ok).toBe(true);
    expect(ok.status).toBe(201);
    await expect(ok.json()).resolves.toEqual({ id: 1 });

    const failed = errorResponse(404, 'Course not found', 'Not Found');
    expect(failed.ok).toBe(false);
    await expect(failed.json()).resolves.toEqual({ statusCode: 404, message: 'Course not found' });
  });

  it('records requests and answers them in order', async () => {
    const fake = createTestFetch([jsonResponse({ first: true }), jsonResponse({ second: true })]);

    await fake.fetch('https://api/x', { method: 'POST', headers: { A: 'b' }, body: '{"n":1}' });
    await fake.fetch('https://api/y');

    expect(fake.requests).toEqual([
      { url: 'https://api/x', method: 'POST', headers: { A: 'b' }, body: { n: 1 } },
      { url: 'https://api/y', method: 'GET', headers: {}, body: undefined },
    ]);
  });

  it('fails loudly when a request has no queued response', async () => {
    const fake = createTestFetch([]);
    await expect(fake.fetch('https://api/z', { method: 'DELETE' })).rejects.toThrow(
      'unexpected request DELETE https://api/z',
    );
  });

  it('sends bearer auth and JSON bodies through the API client', async () => {
    const fake = createTestFetch([jsonResponse({ ok: true }), jsonResponse({ patched: true })]);
    const client = createTestApiClient({ baseURL: 'https://api', token: 'tok', fetch: fake.fetch });

    await expect(client.get('/v1/a')).resolves.toEqual({ ok: true });
    await expect(client.patch('/v1/a', { title: 'x' })).resolves.toEqual({ patched: true });

    expect(fake.requests[0]?.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer tok' });
    expect(fake.requests[1]?.body).toEqual({ title: 'x' });
  });

  it('omits the Authorization header when no token is configured', async () => {
    const fake = createTestFetch([jsonResponse({})]);
    const client = createTestApiClient({ baseURL: 'https://api', fetch: fake.fetch });

    await client.delete('/v1/a');

    expect(fake.requests[0]?.headers).not.toHaveProperty('Authorization');
    expect(fake.requests[0]?.method).toBe('DELETE');
  });

  it('throws an error carrying statusCode for non-2xx responses', async () => {
    const fake = createTestFetch([errorResponse(403, 'Forbidden')]);
    const client = createTestApiClient({ baseURL: 'https://api', fetch: fake.fetch });

    const error = await captureError(client.post('/v1/a', {}));

    expect(error.message).toBe('Forbidden');
    expect(error.statusCode).toBe(403);
  });

  it('falls back to the HTTP status when the error body is not JSON', async () => {
    const fake = createTestFetch([
      { ok: false, status: 500, statusText: 'Server Error', json: () => Promise.reject(new SyntaxError('bad')) },
    ]);
    const client = createTestApiClient({ baseURL: 'https://api', fetch: fake.fetch });

    const error = await captureError(client.get('/v1/a'));

    expect(error.message).toBe('Server Error');
    expect(error.statusCode).toBe(500);
  });
});

describe('custom matchers', () => {
  it('validates UUIDs', () => {
    expect(toBeValidUuid('123e4567-e89b-12d3-a456-426614174000').pass).toBe(true);
    expect(toBeValidUuid('not-a-uuid').pass).toBe(false);
    expect(toBeValidUuid(42).pass).toBe(false);
    expect(toBeValidUuid('123e4567-e89b-12d3-a456-426614174000').message()).toContain('valid UUID');
  });

  it('validates Stellar public keys', () => {
    const key = 'G' + 'A'.repeat(55);
    expect(toBeStellarPublicKey(key).pass).toBe(true);
    expect(toBeStellarPublicKey('S' + 'A'.repeat(55)).pass).toBe(false);
    expect(toBeStellarPublicKey('G' + 'a'.repeat(55)).pass).toBe(false);
  });

  it('validates ISO-8601 date-times with an offset', () => {
    expect(toBeIsoDateTime('2024-01-01T00:00:00Z').pass).toBe(true);
    expect(toBeIsoDateTime('2024-01-01T00:00:00.123+02:00').pass).toBe(true);
    expect(toBeIsoDateTime('2024-01-01').pass).toBe(false);
    expect(toBeIsoDateTime('2024-13-45T00:00:00Z').pass).toBe(false);
  });

  it('validates Bearer authorization values', () => {
    expect(toBeBearerAuthorization('Bearer abc.def').pass).toBe(true);
    expect(toBeBearerAuthorization('Basic abc').pass).toBe(false);
    expect(toBeBearerAuthorization('Bearer ').pass).toBe(false);
  });

  it('registers every matcher on an expect-like object', () => {
    const extend = jest.fn();
    registerMatchers({ extend });

    expect(extend).toHaveBeenCalledTimes(1);
    const registered = extend.mock.calls[0]?.[0] as Record<string, (value: unknown) => { pass: boolean }>;
    expect(Object.keys(registered).sort()).toEqual([
      'toBeBearerAuthorization',
      'toBeIsoDateTime',
      'toBeStellarPublicKey',
      'toBeValidUuid',
    ]);
    expect(registered['toBeValidUuid']?.('123e4567-e89b-12d3-a456-426614174000').pass).toBe(true);
  });
});
