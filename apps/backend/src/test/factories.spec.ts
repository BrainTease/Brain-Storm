/**
 * Tests for the backend factory barrel and factory-backed fixture helpers —
 * Issue #1684.
 *
 * Verifies that every shared factory (user, course, credential, progress,
 * payment and the pre-existing enrollment/quiz ones) is re-exported through
 * `apps/backend/tests/factories`, honours overrides and createMany, and that
 * the HTTP user generator now derives its data from UserFactory instead of
 * inline literals.
 */
import {
  UserFactory,
  CourseFactory,
  EnrollmentFactory,
  QuizFactory,
  CredentialFactory,
  ProgressFactory,
  PaymentFactory,
} from '../../tests/factories';

import { generateTestUser, generateTestEmail } from './http-fixtures';

// ── Barrel re-exports ─────────────────────────────────────────────────────────

describe('backend factory barrel (#1684)', () => {
  it('re-exports the user factory with working create/createMany', () => {
    const admin = UserFactory.create({ role: 'admin' });
    expect(admin.role).toBe('admin');
    expect(admin.email).toContain('@');
    expect(admin.name).toContain(admin.firstName);

    const instructors = UserFactory.createMany(3, { role: 'instructor' });
    expect(instructors).toHaveLength(3);
    expect(new Set(instructors.map((u) => u.email)).size).toBe(3);
  });

  it('re-exports the course factory honouring overrides', () => {
    const draft = CourseFactory.create({ status: 'draft', published: false, title: 'Pinned' });
    expect(draft.status).toBe('draft');
    expect(draft.published).toBe(false);
    expect(draft.title).toBe('Pinned');
    // Instructor name and id stay internally consistent.
    expect(draft.instructor.length).toBeGreaterThan(0);
    expect(draft.instructorId).toBeTruthy();
  });

  it('re-exports the enrollment factory pinning relationships', () => {
    const enrollment = EnrollmentFactory.create({
      userId: 'user-1',
      courseId: 'course-1',
      progress: 75,
      status: 'completed',
    });
    expect(enrollment.userId).toBe('user-1');
    expect(enrollment.courseId).toBe('course-1');
    expect(enrollment.progress).toBe(75);
    expect(enrollment.status).toBe('completed');
  });

  it('re-exports the quiz factory defaults', () => {
    const quiz = QuizFactory.create({ passingScore: 90 });
    expect(quiz.passingScore).toBe(90);
    expect(quiz.questions).toBeGreaterThanOrEqual(5);
  });
});

// ── Credential factory (#1684) ────────────────────────────────────────────────

describe('CredentialFactory (#1684)', () => {
  it('creates an issued credential with a tx hash and course name', () => {
    const credential = CredentialFactory.create();
    expect(credential.status).toBe('issued');
    expect(credential.txHash).toMatch(/^tx_/);
    expect(credential.courseName.length).toBeGreaterThan(0);
    expect(credential.issuedAt).toBeInstanceOf(Date);
  });

  it('honours overrides including pending/revoked states', () => {
    const pending = CredentialFactory.create({ status: 'pending', txHash: null });
    expect(pending.status).toBe('pending');
    expect(pending.txHash).toBeNull();

    const revoked = CredentialFactory.create({ status: 'revoked' });
    expect(revoked.status).toBe('revoked');
  });

  it('createMany keeps ids and tx hashes unique', () => {
    const batch = CredentialFactory.createMany(5, { userId: 'user-1', courseId: 'course-1' });
    expect(batch).toHaveLength(5);
    expect(new Set(batch.map((c) => c.id)).size).toBe(5);
    expect(new Set(batch.map((c) => c.txHash)).size).toBe(5);
    // Relationship pinning is preserved across the batch.
    for (const credential of batch) {
      expect(credential.userId).toBe('user-1');
      expect(credential.courseId).toBe('course-1');
    }
  });
});

// ── Progress factory (#1684) ──────────────────────────────────────────────────

describe('ProgressFactory (#1684)', () => {
  it('defaults completed to true exactly when progressPct is 100', () => {
    const done = ProgressFactory.create({ progressPct: 100 });
    expect(done.completed).toBe(true);

    const partial = ProgressFactory.create({ progressPct: 60 });
    expect(partial.completed).toBe(false);
  });

  it('derives txHash presence from progress', () => {
    const zero = ProgressFactory.create({ progressPct: 0 });
    expect(zero.txHash).toBeNull();

    const started = ProgressFactory.create({ progressPct: 10 });
    expect(started.txHash).toMatch(/^tx_/);
  });

  it('createMany propagates overrides', () => {
    const rows = ProgressFactory.createMany(4, { userId: 'user-2', courseId: 'course-2' });
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.userId).toBe('user-2');
      expect(row.courseId).toBe('course-2');
    }
  });
});

// ── Payment factory (#1684) ───────────────────────────────────────────────────

describe('PaymentFactory (#1684)', () => {
  it('creates a completed stripe payment by default', () => {
    const payment = PaymentFactory.create();
    expect(payment.status).toBe('completed');
    expect(payment.provider).toBe('stripe');
    expect(payment.providerSessionId).toMatch(/^cs_/);
    expect(payment.txHash).toBeNull();
  });

  it('supports stellar provider overrides with a tx hash', () => {
    const stellar = PaymentFactory.create({ provider: 'stellar', txHash: 'STELLAR_TX_1' });
    expect(stellar.provider).toBe('stellar');
    expect(stellar.txHash).toBe('STELLAR_TX_1');
  });

  it('createMany yields unique sessions', () => {
    const batch = PaymentFactory.createMany(3);
    expect(new Set(batch.map((p) => p.id)).size).toBe(3);
    expect(new Set(batch.map((p) => p.providerSessionId)).size).toBe(3);
  });
});

// ── Factory-backed HTTP user generator (#1684) ────────────────────────────────

describe('generateTestUser derives from UserFactory (#1684)', () => {
  it('returns a complete TestUserData payload with a unique factory email', () => {
    const user = generateTestUser();
    expect(user.email).toContain('@');
    expect(user.password).toBe('TestPassword123!');
    expect(user.role).toBe('student');
    expect(user.firstName.length).toBeGreaterThan(0);
    expect(user.lastName.length).toBeGreaterThan(0);
  });

  it('honours overrides on top of factory-generated defaults', () => {
    const instructor = generateTestUser({
      role: 'instructor',
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
    expect(instructor.role).toBe('instructor');
    expect(instructor.firstName).toBe('Ada');
    expect(instructor.lastName).toBe('Lovelace');
  });

  it('produces unique emails across successive calls', () => {
    const seen = new Set(
      Array.from({ length: 20 }, () => generateTestUser().email)
    );
    expect(seen.size).toBe(20);
  });

  it('keeps the standalone email generator available for fixed-prefix cases', () => {
    const email = generateTestEmail('enrollmock');
    expect(email).toMatch(/^enrollmock-.*@test\.com$/);
  });
});
