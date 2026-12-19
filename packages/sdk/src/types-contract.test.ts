/**
 * Contract tests: SDK DTO interfaces vs. the backend DTO classes they mirror.
 *
 * `openapi.json` is generated on demand (see `scripts/check-openapi-spec.sh`) and
 * is not committed, so the SDK types are validated against the backend DTO
 * source instead. Each pair below must agree on property names, optionality and
 * primitive types. Where the SDK narrows a backend `string` to a union (e.g.
 * `level`), only the optionality and the property name are compared.
 */
import fs from 'node:fs';
import path from 'node:path';

const SDK_SOURCE = fs.readFileSync(path.resolve(__dirname, 'index.ts'), 'utf8');
const BACKEND_SRC = path.resolve(__dirname, '../../../apps/backend/src');

type Member = { name: string; optional: boolean; type: string };

function readBackend(relative: string): string {
  return fs.readFileSync(path.join(BACKEND_SRC, relative), 'utf8');
}

/** Extracts the 2-space-indented members of a top-level `export interface NAME {` block. */
function sdkMembers(name: string): Member[] {
  const start = SDK_SOURCE.indexOf(`export interface ${name} {`);
  if (start === -1) throw new Error(`SDK interface ${name} not found`);
  const end = SDK_SOURCE.indexOf('\n}', start);
  return parseMembers(SDK_SOURCE.slice(start, end), /^ {2}(\w+)(\?)?: (.+);$/gm);
}

/** Extracts the 2-space-indented members of `export class NAME` (or `class NAME`). */
function backendMembers(source: string, className: string): Member[] {
  const start = source.search(new RegExp(`class ${className}\\b`));
  if (start === -1) throw new Error(`backend class ${className} not found`);
  const end = source.indexOf('\n}', start);
  return parseMembers(source.slice(start, end), /^ {2}(\w+)(\?|!): (.+);$/gm);
}

/** `?` marks an optional member in both SDK (`name?:`) and backend (`name?:`) sources; `!` is required. */
function parseMembers(body: string, pattern: RegExp): Member[] {
  const members: Member[] = [];
  for (const match of body.matchAll(pattern)) {
    const [, name = '', marker = '', type = ''] = match;
    members.push({
      name,
      optional: marker === '?',
      type: type.trim(),
    });
  }
  return members;
}

const PRIMITIVES = ['string', 'number', 'boolean'];

function primitiveOf(type: string): string | null {
  return PRIMITIVES.includes(type) ? type : null;
}

/**
 * Asserts that every SDK member exists on the backend with matching optionality,
 * and that primitive types agree. Backend-only members are allowed only when
 * `allowBackendOnly` lists them (e.g. fields inherited from PaginationDto).
 */
function expectMirrors(sdk: Member[], backend: Member[], allowBackendOnly: string[] = []) {
  expect(sdk.length).toBeGreaterThan(0);
  expect(backend.length).toBeGreaterThan(0);
  const backendByName = new Map(backend.map((m) => [m.name, m]));
  for (const member of sdk) {
    const counterpart = backendByName.get(member.name);
    expect(counterpart).toBeDefined();
    if (!counterpart) continue;
    expect(member.optional).toBe(counterpart.optional);
    const sdkPrimitive = primitiveOf(member.type);
    const backendPrimitive = primitiveOf(counterpart.type);
    if (sdkPrimitive && backendPrimitive) {
      expect(sdkPrimitive).toBe(backendPrimitive);
    }
  }
  const sdkNames = new Set(sdk.map((m) => m.name));
  const unexpected = backend
    .map((m) => m.name)
    .filter((name) => !sdkNames.has(name) && !allowBackendOnly.includes(name));
  expect(unexpected).toEqual([]);
}

describe('SDK types mirror backend DTOs', () => {
  it('RecordProgressDto matches RecordProgressDto (progress)', () => {
    const backend = backendMembers(readBackend('progress/dto/record-progress.dto.ts'), 'RecordProgressDto');
    expectMirrors(sdkMembers('RecordProgressDto'), backend);
  });

  it('CreateCourseDto matches the backend create payload', () => {
    const backend = backendMembers(readBackend('courses/dto/create-course.dto.ts'), 'CreateCourseDto');
    expectMirrors(sdkMembers('CreateCourseDto'), backend);
  });

  it('UpdateCourseDto matches the backend update payload', () => {
    const backend = backendMembers(readBackend('courses/dto/update-course.dto.ts'), 'UpdateCourseDto');
    expectMirrors(sdkMembers('UpdateCourseDto'), backend);
  });

  it('UpdateUserDto matches the backend update payload', () => {
    const backend = backendMembers(readBackend('users/dto/update-user.dto.ts'), 'UpdateUserDto');
    expectMirrors(sdkMembers('UpdateUserDto'), backend);
  });

  it('CourseQueryParams matches CourseQueryDto plus inherited pagination fields', () => {
    const query = backendMembers(readBackend('courses/dto/course-query.dto.ts'), 'CourseQueryDto');
    const pagination = backendMembers(readBackend('common/dto/pagination.dto.ts'), 'PaginationDto');
    expectMirrors(sdkMembers('CourseQueryParams'), [...query, ...pagination]);
  });
});
