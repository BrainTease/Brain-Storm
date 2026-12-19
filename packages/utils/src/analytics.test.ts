import { CORE_EVENTS, EVENT_CATEGORIES, PII_FIELDS, scrubPII } from './analytics';

describe('analytics taxonomy', () => {
  it('uses unique event names', () => {
    const names = Object.values(CORE_EVENTS);
    expect(new Set(names).size).toBe(names.length);
  });

  it('exposes the expected event categories', () => {
    expect(EVENT_CATEGORIES).toEqual({
      USER: 'user',
      COURSE: 'course',
      ENROLLMENT: 'enrollment',
      CREDENTIAL: 'credential',
      TIP: 'tip',
      REVIEW: 'review',
      DISCOVERY: 'discovery',
    });
  });

  it('lists the superset of PII fields including privateKey', () => {
    expect(PII_FIELDS).toEqual(expect.arrayContaining(['email', 'password', 'privateKey']));
  });
});

describe('scrubPII', () => {
  it('removes top-level PII fields and keeps other data', () => {
    const out = scrubPII({ courseId: 'c1', email: 'a@b.c', password: 'x' });
    expect(out).toEqual({ courseId: 'c1' });
  });

  it('removes PII fields from nested objects', () => {
    const out = scrubPII({ meta: { fullName: 'Ada', page: 2 } });
    expect(out).toEqual({ meta: { page: 2 } });
  });

  it('does not mutate the original payload', () => {
    const input = { email: 'a@b.c', courseId: 'c1' };
    scrubPII(input);
    expect(input).toEqual({ email: 'a@b.c', courseId: 'c1' });
  });

  it('leaves arrays untouched', () => {
    const out = scrubPII({ items: [{ email: 'kept-in-array' }] });
    expect(out.items).toEqual([{ email: 'kept-in-array' }]);
  });
});
