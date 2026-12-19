# Critical endpoints load test (k6)

Issue #1697. The k6 script `scripts/load-tests/critical-endpoints.js` exercises the critical
learner path: **login → course list → enrollment**.

## Targets

| Endpoint    | Method & path          | p95 target | Max error rate |
| ----------- | ---------------------- | ---------- | -------------- |
| login       | `POST /v1/auth/login`  | 500 ms     | 1%             |
| course list | `GET /v1/courses`      | 300 ms     | 1%             |
| enrollment  | `POST /v1/enrollments` | 800 ms     | 1%             |

Overall check pass rate must stay above 99%. A `409 Already enrolled` response counts as
healthy, since virtual users re-enroll in the same course on later iterations.

## Running

```bash
k6 run \
  -e API_URL=https://staging-api.brain-storm.com \
  -e K6_LOAD_EMAIL=loadtest@example.com \
  -e K6_LOAD_PASSWORD="$LOADTEST_PASSWORD" \
  scripts/load-tests/critical-endpoints.js
```

Optional: `K6_COURSE_ID` pins the course to enroll in. Otherwise the first course from
`GET /v1/courses` is used.

The login endpoint is throttled (5 requests per minute per client). Each virtual user logs in
once and reuses its token, so the target environment must allow roughly one login per virtual
user per run. Run against staging, not production.

## Saved results

`handleSummary` writes two files into `RESULTS_DIR` (default `results/`) on every run:

- `critical-endpoints.md`: a per-endpoint p95 target table, pass/fail, and a latency table.
- `critical-endpoints-summary.json`: the raw k6 summary, for trend tooling.

These files are written locally by the runner. To keep a run in the repository, copy the
generated markdown into `docs/performance/results/` with the run date in the filename.

## Keeping this in sync

The thresholds in the script are generated from `P95_TARGETS_MS`. The quality test
`__tests__/quality/issue-1697-critical-endpoints-load-test.test.ts` fails if the table above
drifts from the script.
