/**
 * Test factories for apps/backend/tests (integration & pact tests).
 *
 * All factory implementations now live in the shared
 * packages/types/src/test-utils module so that every workspace package
 * can import them from a single canonical location.
 *
 * Closes #861 — consolidate duplicate test fixtures into a shared
 * packages/types test-utils module.
 * Closes #1684 — surface the credential/progress/payment factories through
 * this barrel so backend suites no longer build inline fixture literals.
 */
export {
  UserFactory,
  CourseFactory,
  EnrollmentFactory,
  QuizFactory,
  CredentialFactory,
  ProgressFactory,
  PaymentFactory,
} from '@brain-storm/types/test-utils';

export type {
  TestUser,
  TestCourse,
  TestEnrollment,
  TestQuiz,
  TestCredential,
  TestProgress,
  TestPayment,
  UserRole,
  EnrollmentStatus,
  CourseStatus,
  CredentialStatus,
  PaymentStatus,
} from '@brain-storm/types/test-utils';
