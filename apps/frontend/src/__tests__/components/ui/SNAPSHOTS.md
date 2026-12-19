# Snapshot Test Policy

Brain-Storm does **not** use snapshot matchers (`toMatchSnapshot`, `toMatchInlineSnapshot`)
in the frontend or the SDK. Tests assert the behaviour and structure that matter,
using targeted queries.

This policy was adopted in issue #1694. It is enforced by
`npm run test:snapshot:hygiene` (`scripts/test-snapshot-hygiene.mjs`), which fails when:

- a `__snapshots__/` directory or `.snap` file exists under `apps/`, `packages/` or `__tests__/`, or
- a `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs` or `.cjs` file calls `toMatchSnapshot(` or `toMatchInlineSnapshot(`.

## Why not snapshots

- **Brittle.** A snapshot breaks on any markup or class-name change, including changes that
  do not affect behaviour, so reviewers learn to update it without reading the diff.
- **Hard to review.** Large generated blobs hide the one assertion that matters.
- **Weak signal.** A snapshot only says "output changed", not what the output should be.

## What to write instead

Assert the specific thing the user or caller relies on:

| Instead of                       | Write                                                                 |
| -------------------------------- | --------------------------------------------------------------------- |
| `expect(container).toMatchSnapshot()` | `getByRole` / `getByText` plus `toBeInTheDocument()`             |
| Checking a whole class string    | `toHaveClass('rounded-md')` for the classes that carry meaning        |
| Checking a full JSON payload     | `toEqual` on the fields the caller reads, or a schema check            |
| Checking an SDK request          | Assert the URL, method and body on the mocked `fetch`                 |

Keep assertions focused: one behaviour per `it`, and avoid asserting on incidental
wrapper elements or generated class names.

## When a visual change must be caught

Use the Playwright visual suite (`npm run test:visual` in `apps/frontend`), which
has its own baseline workflow and review step. Do not reintroduce Jest or Vitest snapshots
for visual regressions.

## Migrating an existing snapshot

1. Read the snapshot to see what it protects. Do not copy it wholesale.
2. Replace it with targeted assertions on those behaviours.
3. Delete the `.snap` file and its `__snapshots__/` directory.
4. Run `npm run test:snapshot:hygiene` and the affected test file.

## Current state

- `src/__tests__/components/ui/loading-empty-states.test.tsx` covers the Skeleton, CourseCardSkeleton,
  CourseListSkeleton and EmptyState components with targeted assertions. It replaces the former
  `LoadingEmptyStates.snapshot.test.tsx` (deleted).
- No snapshot files remain in the repository.
