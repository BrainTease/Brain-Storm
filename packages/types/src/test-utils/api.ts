/**
 * API-call helpers for tests.
 *
 * These are framework-agnostic test doubles. They do not depend on Jest or
 * Vitest, so the same helpers work in either runner.
 */

export interface TestHttpResponse {
  ok: boolean;
  status: number;
  statusText: string;
  json: () => Promise<unknown>;
}

/** Builds a successful JSON response double. */
export function jsonResponse(body: unknown = {}, status = 200, statusText = 'OK'): TestHttpResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: () => Promise.resolve(body),
  };
}

/** Builds an error response double whose body is a standard API error envelope. */
export function errorResponse(status: number, message: string, statusText = 'Error'): TestHttpResponse {
  return {
    ok: false,
    status,
    statusText,
    json: () => Promise.resolve({ statusCode: status, message }),
  };
}

export interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

export interface TestFetch {
  fetch: (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<TestHttpResponse>;
  requests: RecordedRequest[];
}

/**
 * Creates a `fetch` double that answers requests from a queue, in order, and
 * records every request for assertions.
 *
 * @throws {Error} at call time when the queue is empty, so an unexpected request fails loudly.
 */
export function createTestFetch(responses: TestHttpResponse[]): TestFetch {
  const queue = [...responses];
  const requests: RecordedRequest[] = [];

  const fetch: TestFetch['fetch'] = (url, init = {}) => {
    requests.push({
      url,
      method: init.method ?? 'GET',
      headers: init.headers ?? {},
      body: init.body === undefined ? undefined : (JSON.parse(init.body) as unknown),
    });
    const next = queue.shift();
    if (!next) {
      return Promise.reject(new Error(`createTestFetch: unexpected request ${init.method ?? 'GET'} ${url}`));
    }
    return Promise.resolve(next);
  };

  return { fetch, requests };
}

export interface TestApiClientOptions {
  baseURL: string;
  token?: string;
  fetch: TestFetch['fetch'];
}

export interface TestApiClient {
  request: (method: string, path: string, body?: unknown) => Promise<unknown>;
  get: (path: string) => Promise<unknown>;
  post: (path: string, body?: unknown) => Promise<unknown>;
  patch: (path: string, body?: unknown) => Promise<unknown>;
  delete: (path: string) => Promise<unknown>;
}

/**
 * A minimal JSON API client for integration-style tests. It adds the bearer
 * token, serialises bodies, and throws an error that carries `statusCode` for
 * non-2xx responses, matching the SDK's error shape.
 */
export function createTestApiClient(options: TestApiClientOptions): TestApiClient {
  const request = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
    const init: { method: string; headers: Record<string, string>; body?: string } = { method, headers };
    if (body !== undefined) init.body = JSON.stringify(body);

    const response = await options.fetch(`${options.baseURL}${path}`, init);
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { message?: string; statusCode?: number };
      throw Object.assign(new Error(payload.message ?? response.statusText), {
        statusCode: payload.statusCode ?? response.status,
      });
    }
    return response.json();
  };

  return {
    request,
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    patch: (path, body) => request('PATCH', path, body),
    delete: (path) => request('DELETE', path),
  };
}
