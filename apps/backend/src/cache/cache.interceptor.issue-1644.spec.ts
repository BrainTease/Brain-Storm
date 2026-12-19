import { of } from 'rxjs';
import { CacheInterceptor } from './cache.interceptor';
import { CACHE_PREFIX_KEY, CACHE_TTL_KEY } from './cache.decorators';

describe('read-heavy endpoint cache interceptor (#1644)', () => {
  const contextFor = (method: string, handler = jest.fn(), request: any = {}) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          method,
          path: '/courses',
          query: { page: '2' },
          user: { id: 'u1' },
          ...request,
        }),
      }),
      getHandler: () => handler,
    }) as any;

  it('uses user, path, query, prefix, and jittered TTL for GET responses', async () => {
    const handler = jest.fn();
    const reflector = { get: jest.fn((key: string) => (key === CACHE_TTL_KEY ? 120 : 'course:')) };
    const cache = { getOrSet: jest.fn(async (_key, factory) => factory()) };
    const invalidation = { getTtlWithJitter: jest.fn().mockReturnValue(126) };
    const interceptor = new CacheInterceptor(cache as any, invalidation as any, reflector as any);
    const result = await interceptor
      .intercept(contextFor('GET', handler) as any, { handle: () => of({ id: 'c1' }) } as any)
      .toPromise();
    expect(result).toEqual({ id: 'c1' });
    expect(cache.getOrSet).toHaveBeenCalledWith(
      'course:u1:/courses:{"page":"2"}',
      expect.any(Function),
      126
    );
  });

  it('does not cache non-GET requests or GET handlers without a TTL', () => {
    const handler = jest.fn();
    const cache = { getOrSet: jest.fn() };
    const invalidation = { getTtlWithJitter: jest.fn() };
    const reflector = { get: jest.fn().mockReturnValue(undefined) };
    const interceptor = new CacheInterceptor(cache as any, invalidation as any, reflector as any);
    const next = { handle: () => of('ok') } as any;
    expect(interceptor.intercept(contextFor('POST', handler), next)).toBe(next.handle());
    expect(interceptor.intercept(contextFor('GET', handler), next)).toBe(next.handle());
    expect(cache.getOrSet).not.toHaveBeenCalled();
  });
});
