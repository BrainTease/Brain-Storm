import { describe, expect, it } from 'vitest';

import { classifyErrorCode, classifyStatus } from '@/lib/apiClient';

describe('API service error mapping', () => {
  it.each([
    ['UNAUTHENTICATED', 'unauthorized'],
    ['ACCESS_FORBIDDEN', 'forbidden'],
    ['RESOURCE_NOT_FOUND', 'not_found'],
    ['ALREADY_EXISTS', 'conflict'],
    ['INVALID_COURSE', 'validation'],
    ['INTERNAL_FAILURE', 'server'],
  ] as const)('maps backend code %s to %s', (code, kind) => {
    expect(classifyErrorCode(code)).toBe(kind);
  });

  it.each([
    [undefined, 'network'],
    [400, 'validation'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'conflict'],
    [503, 'server'],
    [302, 'unknown'],
  ] as const)('maps HTTP status %s to %s', (status, kind) => {
    expect(classifyStatus(status)).toBe(kind);
  });
});
