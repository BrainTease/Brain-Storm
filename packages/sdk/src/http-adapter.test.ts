import { BrainStormClient, getStellarNetworkConfig, STELLAR_NETWORK_CONFIGS } from './index';

/**
 * Branch coverage for the fetch-based HTTP adapter and the network-config lookup.
 * `fetch` is mocked globally; no network access.
 */

const BASE_URL = 'https://api.example.com';

type MockResponse = {
  ok: boolean;
  status: number;
  statusText: string;
  json: jest.Mock;
};

const okResponse = (body: unknown = {}): MockResponse => ({
  ok: true,
  status: 200,
  statusText: 'OK',
  json: jest.fn().mockResolvedValue(body),
});

let fetchMock: jest.Mock;

beforeEach(() => {
  fetchMock = jest.fn();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (global as any).fetch = fetchMock;
});

/** Awaits a promise that must reject and returns the rejection reason. */
async function captureError(promise: Promise<unknown>): Promise<Error & { statusCode?: number }> {
  try {
    await promise;
  } catch (e) {
    return e as Error & { statusCode?: number };
  }
  throw new Error('expected the promise to reject');
}

const headersOf = (callIndex = -1): Record<string, string> => {
  const call = fetchMock.mock.calls.at(callIndex);
  return (call?.[1] as RequestInit).headers as Record<string, string>;
};

describe('getStellarNetworkConfig', () => {
  it('defaults to testnet when no network is given', () => {
    expect(getStellarNetworkConfig(undefined)).toBe(STELLAR_NETWORK_CONFIGS.testnet);
    expect(getStellarNetworkConfig(null)).toBe(STELLAR_NETWORK_CONFIGS.testnet);
  });

  it('matches networks case-insensitively', () => {
    expect(getStellarNetworkConfig('MAINNET')).toBe(STELLAR_NETWORK_CONFIGS.mainnet);
    expect(getStellarNetworkConfig('Testnet')).toBe(STELLAR_NETWORK_CONFIGS.testnet);
  });

  it('falls back to testnet for unrecognised network names', () => {
    expect(getStellarNetworkConfig('futurenet')).toBe(STELLAR_NETWORK_CONFIGS.testnet);
  });
});

describe('FetchHttpAdapter headers', () => {
  it('sends no Authorization header until a token is set', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce(okResponse({ balances: [] }));

    await client.stellar.getBalance('GABC');

    expect(headersOf()).not.toHaveProperty('Authorization');
    expect(headersOf()).toEqual({ 'Content-Type': 'application/json' });
  });

  it('uses the token passed to the constructor', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL, token: 'persisted' });
    fetchMock.mockResolvedValueOnce(okResponse({ balances: [] }));

    await client.stellar.getBalance('GABC');

    expect(headersOf()['Authorization']).toBe('Bearer persisted');
  });

  it('replaces the token for every resource namespace after setToken', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL, token: 'old' });
    client.setToken('new');
    fetchMock.mockResolvedValueOnce(okResponse({ id: 'u1' }));

    await client.users.getProfile('u1');

    expect(headersOf()['Authorization']).toBe('Bearer new');
  });
});

describe('FetchHttpAdapter error handling', () => {
  it('uses the server error body when a non-2xx response is JSON', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      statusText: 'Conflict',
      json: jest.fn().mockResolvedValue({ statusCode: 409, message: 'Email already registered' }),
    });

    const error = await captureError(client.auth.register({ email: 'a@b.co', password: 'pw' }));

    expect(error.message).toBe('Email already registered');
    expect(error.statusCode).toBe(409);
  });

  it('falls back to the HTTP status text when the error body is not JSON', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected token <')),
    });

    const error = await captureError(client.courses.get('c1'));

    expect(error.message).toBe('Bad Gateway');
    expect(error.statusCode).toBe(502);
  });
});

describe('request shaping', () => {
  it('omits the query string when every filter is undefined', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce(okResponse({ data: [], total: 0, page: 1, limit: 20 }));

    await client.courses.list({ search: undefined, page: undefined });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${BASE_URL}/v1/courses`);
  });

  it('serialises numeric filters into the query string', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce(okResponse({ data: [], total: 0, page: 2, limit: 5 }));

    await client.courses.list({ page: 2, limit: 5, level: 'advanced' });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `${BASE_URL}/v1/courses?page=2&limit=5&level=advanced`,
    );
  });

  it('sends PATCH with a JSON body for profile updates', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce(okResponse({ id: 'u1' }));

    await client.users.updateProfile('u1', { bio: 'hi' });

    const options = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(options.method).toBe('PATCH');
    expect(options.body).toBe(JSON.stringify({ bio: 'hi' }));
  });

  it('sends DELETE for course removal and resolves with undefined on 204 No Content', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 204,
      statusText: 'No Content',
      json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected end of JSON input')),
    });

    await expect(client.courses.remove('c1')).resolves.toBeUndefined();

    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('DELETE');
  });

  it('posts the refresh token when logging out', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce(okResponse(undefined));

    await client.auth.logout('refresh-123');

    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${BASE_URL}/v1/auth/logout`);
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).body).toBe(
      JSON.stringify({ refresh_token: 'refresh-123' }),
    );
  });

  it('reads a learner course progress record with a GET', async () => {
    const client = new BrainStormClient({ baseURL: BASE_URL });
    fetchMock.mockResolvedValueOnce(okResponse({ progressPct: 40 }));

    await client.progress.getMyCourseProgress('course-9');

    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${BASE_URL}/v1/progress/my/course-9`);
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('GET');
  });
});
