// k6 load test for the critical user path: login -> course list -> enrollment.
//
// Run:
//   k6 run -e API_URL=https://staging-api.example.com \
//          -e K6_LOAD_EMAIL=loadtest@example.com \
//          -e K6_LOAD_PASSWORD=... \
//          scripts/load-tests/critical-endpoints.js
//
// Optional env:
//   K6_COURSE_ID  - course to enroll in (defaults to the first course returned by GET /v1/courses)
//   RESULTS_DIR   - where handleSummary writes results (default: results)
//
// Note: POST /v1/auth/login is rate-limited (5/min per client). Each virtual user logs in
// once and reuses its token, so the target environment must allow ~VUs logins per run.

import { check, fail, sleep } from 'k6';
import http from 'k6/http';

const BASE_URL = __ENV.API_URL || 'http://localhost:3000';
const API = `${BASE_URL}/v1`;
const EMAIL = __ENV.K6_LOAD_EMAIL || 'loadtest@example.com';
const PASSWORD = __ENV.K6_LOAD_PASSWORD || 'password123';
const RESULTS_DIR = __ENV.RESULTS_DIR || 'results';

// p95 latency targets in milliseconds. Keep in sync with
// docs/performance/critical-endpoints-load-test.md (checked by the quality test).
export const P95_TARGETS_MS = {
  login: 500,
  courses: 300,
  enrollment: 800,
};

export const MAX_ERROR_RATE = 0.01;

export const options = {
  scenarios: {
    critical_path: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 20 },
        { duration: '1m', target: 20 },
        { duration: '15s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    'http_req_duration{endpoint:login}': [`p(95)<${P95_TARGETS_MS.login}`],
    'http_req_duration{endpoint:courses}': [`p(95)<${P95_TARGETS_MS.courses}`],
    'http_req_duration{endpoint:enrollment}': [`p(95)<${P95_TARGETS_MS.enrollment}`],
    'http_req_failed{endpoint:login}': [`rate<${MAX_ERROR_RATE}`],
    'http_req_failed{endpoint:courses}': [`rate<${MAX_ERROR_RATE}`],
    'http_req_failed{endpoint:enrollment}': [`rate<${MAX_ERROR_RATE}`],
    checks: ['rate>0.99'],
  },
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Per-VU state: module scope persists across iterations for the same VU.
let token = null;
let courseId = __ENV.K6_COURSE_ID || null;

export function login() {
  const res = http.post(`${API}/auth/login`, JSON.stringify({ email: EMAIL, password: PASSWORD }), {
    headers: JSON_HEADERS,
    tags: { endpoint: 'login' },
  });
  const ok = check(res, {
    'login: status 200': (r) => r.status === 200,
    'login: returns access_token': (r) => {
      try {
        return typeof r.json('access_token') === 'string';
      } catch {
        return false;
      }
    },
  });
  return ok ? res.json('access_token') : null;
}

export function listCourses(authToken) {
  const res = http.get(`${API}/courses`, {
    headers: { Authorization: `Bearer ${authToken}` },
    tags: { endpoint: 'courses' },
  });
  check(res, { 'courses: status 200': (r) => r.status === 200 });
  try {
    const body = res.json();
    const list = Array.isArray(body) ? body : body && body.data;
    return Array.isArray(list) && list.length > 0 ? list[0].id : null;
  } catch {
    return null;
  }
}

export function enroll(authToken, targetCourseId) {
  const res = http.post(`${API}/enrollments`, JSON.stringify({ courseId: targetCourseId }), {
    headers: { ...JSON_HEADERS, Authorization: `Bearer ${authToken}` },
    tags: { endpoint: 'enrollment' },
  });
  // 409 means the VU is already enrolled from a previous iteration: still a healthy response.
  check(res, {
    'enrollment: created or already enrolled': (r) => r.status === 201 || r.status === 409,
  });
}

export default function () {
  if (!token) {
    token = login();
    if (!token) {
      fail('login failed; cannot run the critical path without a token');
    }
  }

  if (!courseId) {
    courseId = listCourses(token);
  } else {
    listCourses(token);
  }

  if (courseId) {
    enroll(token, courseId);
  }

  sleep(1);
}

function metricLine(data, name) {
  const metric = data.metrics[name];
  if (!metric) return '| n/a | n/a | n/a | n/a |';
  const v = metric.values;
  const fmt = (x) => (typeof x === 'number' ? x.toFixed(2) : 'n/a');
  return `| ${fmt(v.avg)} | ${fmt(v['p(95)'])} | ${fmt(v['p(99)'])} | ${fmt(v.max)} |`;
}

function toMarkdown(data) {
  const lines = [
    '# Critical endpoints load test results',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Target: ${BASE_URL}`,
    '',
    '| Endpoint | p95 target (ms) | Result | Pass |',
    '| --- | --- | --- | --- |',
  ];
  for (const [endpoint, target] of Object.entries(P95_TARGETS_MS)) {
    const metric = data.metrics[`http_req_duration{endpoint:${endpoint}}`];
    const p95 = metric ? metric.values['p(95)'] : undefined;
    const pass =
      metric && metric.thresholds ? Object.values(metric.thresholds).every((t) => t.ok) : false;
    lines.push(
      `| ${endpoint} | ${target} | ${typeof p95 === 'number' ? p95.toFixed(2) + ' ms p95' : 'no data'} | ${pass ? 'yes' : 'no'} |`
    );
  }
  lines.push(
    '',
    '## Latency (ms)',
    '',
    '| Endpoint | avg | p95 | p99 | max |',
    '| --- | --- | --- | --- | --- |'
  );
  for (const endpoint of Object.keys(P95_TARGETS_MS)) {
    lines.push(`| ${endpoint} ${metricLine(data, `http_req_duration{endpoint:${endpoint}}`)}`);
  }
  lines.push(
    '',
    `Total iterations: ${data.metrics.iterations ? data.metrics.iterations.values.count : 'n/a'}`
  );
  return lines.join('\n') + '\n';
}

export function handleSummary(data) {
  return {
    [`${RESULTS_DIR}/critical-endpoints-summary.json`]: JSON.stringify(data, null, 2),
    [`${RESULTS_DIR}/critical-endpoints.md`]: toMarkdown(data),
    stdout: toMarkdown(data),
  };
}
