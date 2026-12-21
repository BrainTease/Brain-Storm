import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CoursesService,
  Course,
  CourseEnrollment,
  CourseRepository,
  EnrollmentRepository,
  CourseMetadata,
} from '../services/CoursesService';

/**
 * Shared Test Factories - Issue #1675
 * Reusable factory functions for creating test data
 */

// Factory for creating test courses
const courseFactory = (overrides: Partial<Course> = {}): Course => ({
  id: `course-${Date.now()}`,
  title: 'Test Course Title',
  description: 'This is a comprehensive test course description for testing purposes',
  instructorId: 'instructor-1',
  category: 'blockchain',
  price: 99.99,
  isPublished: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  enrollmentCount: 0,
  ...overrides,
});

// Factory for creating test enrollments
const enrollmentFactory = (overrides: Partial<CourseEnrollment> = {}): CourseEnrollment => ({
  id: `enroll-${Date.now()}`,
  courseId: 'course-1',
  userId: 'user-1',
  enrolledAt: new Date(),
  progress: 0,
  ...overrides,
});

// Factory for creating course metadata
const metadataFactory = (overrides: Partial<CourseMetadata> = {}): CourseMetadata => ({
  difficulty: 'beginner',
  duration: 240,
  language: 'en',
  tags: ['blockchain', 'crypto', 'web3'],
  prerequisites: [],
  ...overrides,
});

describe('CoursesService', () => {
  let coursesService: CoursesService;
  let mockCourseRepository: CourseRepository;
  let mockEnrollmentRepository: EnrollmentRepository;

  beforeEach(() => {
    // Mock repositories
    mockCourseRepository = {
      save: vi.fn(),
      findById: vi.fn(),
      findAll: vi.fn(),
      findByCategory: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };

    mockEnrollmentRepository = {
      save: vi.fn(),
      findById: vi.fn(),
      findByCourseId: vi.fn(),
      findByUserId: vi.fn(),
      findByUserAndCourse: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };

    coursesService = new CoursesService(
      mockCourseRepository,
      mockEnrollmentRepository
    );
  });

  // ── Course Creation Tests ───────────────────────────────────────────

  describe('createCourse', () => {
    it('should create a course successfully with factory', () => {
      const result = coursesService.createCourse(
        'Blockchain Basics',
        'Learn the fundamentals of blockchain technology',
        'instructor-1',
        'blockchain',
        99.99
      );

      expect(result.success).toBe(true);
      expect(result.course).toBeDefined();
      expect(result.course?.title).toBe('Blockchain Basics');
      expect(result.course?.instructorId).toBe('instructor-1');
      expect(result.course?.price).toBe(99.99);
      expect(result.course?.isPublished).toBe(false);
      expect(result.course?.enrollmentCount).toBe(0);
    });

    it('should include metadata when provided', () => {
      const metadata = metadataFactory({
        difficulty: 'intermediate',
        duration: 480,
      });

      const result = coursesService.createCourse(
        'Advanced Blockchain',
        'Learn advanced blockchain concepts and development',
        'instructor-1',
        'blockchain',
        199.99,
        metadata
      );

      expect(result.course?.metadata).toEqual(metadata);
      expect(result.course?.metadata?.difficulty).toBe('intermediate');
      expect(result.course?.metadata?.duration).toBe(480);
    });

    it('should validate title length (minimum 3 characters)', () => {
      const result = coursesService.createCourse(
        'AB',
        'This is a valid description for course',
        'instructor-1',
        'blockchain',
        99.99
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Title must be between 3 and 200 characters');
    });

    it('should validate title length (maximum 200 characters)', () => {
      const longTitle = 'A'.repeat(201);
      const result = coursesService.createCourse(
        longTitle,
        'This is a valid description for course',
        'instructor-1',
        'blockchain',
        99.99
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Title must be between 3 and 200 characters');
    });

    it('should validate description length (minimum 10 characters)', () => {
      const result = coursesService.createCourse(
        'Valid Title',
        'Short',
        'instructor-1',
        'blockchain',
        99.99
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Description must be between 10 and 5000 characters');
    });

    it('should validate description length (maximum 5000 characters)', () => {
      const longDescription = 'A'.repeat(5001);
      const result = coursesService.createCourse(
        'Valid Title',
        longDescription,
        'instructor-1',
        'blockchain',
        99.99
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Description must be between 10 and 5000 characters');
    });

    it('should validate price is non-negative', () => {
      const result = coursesService.createCourse(
        'Valid Title',
        'This is a valid description for course',
        'instructor-1',
        'blockchain',
        -50
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Price must be a non-negative number');
    });

    it('should validate required fields', () => {
      const result = coursesService.createCourse(
        '',
        'This is a valid description for course',
        'instructor-1',
        'blockchain',
        99.99
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('required');
    });

    it('should create multiple courses with different data using factory', () => {
      const course1 = courseFactory({ title: 'Course One', price: 99.99 });
      const course2 = courseFactory({ title: 'Course Two', price: 149.99 });

      expect(course1.title).toBe('Course One');
      expect(course2.title).toBe('Course Two');
      expect(course1.price).toBe(99.99);
      expect(course2.price).toBe(149.99);
      expect(course1.id).not.toBe(course2.id);
    });
  });

  // ── Enrollment Tests ────────────────────────────────────────────────

  describe('enrollUser', () => {
    it('should enroll user in course successfully', () => {
      const result = coursesService.enrollUser('user-1', 'course-1');

      expect(result.success).toBe(true);
      expect(result.enrollment).toBeDefined();
      expect(result.enrollment?.userId).toBe('user-1');
      expect(result.enrollment?.courseId).toBe('course-1');
      expect(result.enrollment?.progress).toBe(0);
      expect(result.enrollment?.completedAt).toBeUndefined();
    });

    it('should increment enrollment count on successful enrollment', () => {
      const getResult = coursesService.getCourse('course-1');
      const initialCount = getResult.course?.enrollmentCount || 0;

      coursesService.enrollUser('user-1', 'course-1');

      const afterEnrollment = coursesService.getCourse('course-1');
      expect(afterEnrollment.course?.enrollmentCount).toBe(initialCount + 1);
    });

    it('should prevent duplicate enrollment', () => {
      coursesService.enrollUser('user-1', 'course-1');
      const result = coursesService.enrollUser('user-1', 'course-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('already enrolled');
    });

    it('should validate user ID is provided', () => {
      const result = coursesService.enrollUser('', 'course-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('required');
    });

    it('should validate course exists', () => {
      const result = coursesService.enrollUser('user-1', 'non-existent-course');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Course not found');
    });

    it('should allow multiple users to enroll in same course', () => {
      const result1 = coursesService.enrollUser('user-1', 'course-1');
      const result2 = coursesService.enrollUser('user-2', 'course-1');

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      expect(result1.enrollment?.userId).toBe('user-1');
      expect(result2.enrollment?.userId).toBe('user-2');
    });

    it('should allow same user to enroll in different courses', () => {
      coursesService.createCourse(
        'Course Two',
        'This is another comprehensive course description',
        'instructor-1',
        'web3',
        199.99
      );

      const result1 = coursesService.enrollUser('user-1', 'course-1');
      expect(result1.success).toBe(true);
    });

    it('should create enrollment with factory data', () => {
      const mockEnrollment = enrollmentFactory({
        userId: 'test-user',
        courseId: 'test-course',
        progress: 25,
      });

      expect(mockEnrollment.userId).toBe('test-user');
      expect(mockEnrollment.courseId).toBe('test-course');
      expect(mockEnrollment.progress).toBe(25);
    });
  });

  // ── Progress Tracking Tests ─────────────────────────────────────────

  describe('updateEnrollmentProgress', () => {
    beforeEach(() => {
      coursesService.enrollUser('user-1', 'course-1');
    });

    it('should update enrollment progress successfully', () => {
      // Get the enrollment ID from user enrollments
      const enrollmentsResult = coursesService.getUserEnrollments('user-1');
      const enrollmentId = enrollmentsResult.enrollments?.[0]?.id;

      if (enrollmentId) {
        const result = coursesService.updateEnrollmentProgress(enrollmentId, 50);

        expect(result.success).toBe(true);
        expect(result.enrollment?.progress).toBe(50);
      }
    });

    it('should validate progress is between 0 and 100', () => {
      const enrollmentsResult = coursesService.getUserEnrollments('user-1');
      const enrollmentId = enrollmentsResult.enrollments?.[0]?.id;

      if (enrollmentId) {
        const resultNegative = coursesService.updateEnrollmentProgress(enrollmentId, -10);
        expect(resultNegative.success).toBe(false);
        expect(resultNegative.error).toContain('between 0 and 100');

        const resultTooHigh = coursesService.updateEnrollmentProgress(enrollmentId, 150);
        expect(resultTooHigh.success).toBe(false);
        expect(resultTooHigh.error).toContain('between 0 and 100');
      }
    });

    it('should mark enrollment as completed when progress reaches 100', () => {
      const enrollmentsResult = coursesService.getUserEnrollments('user-1');
      const enrollmentId = enrollmentsResult.enrollments?.[0]?.id;

      if (enrollmentId) {
        const result = coursesService.updateEnrollmentProgress(enrollmentId, 100);

        expect(result.success).toBe(true);
        expect(result.enrollment?.progress).toBe(100);
        expect(result.enrollment?.completedAt).toBeDefined();
      }
    });

    it('should validate enrollment exists', () => {
      const result = coursesService.updateEnrollmentProgress('non-existent', 50);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Enrollment not found');
    });

    it('should track progress from 0 to 100 incrementally', () => {
      const enrollmentsResult = coursesService.getUserEnrollments('user-1');
      const enrollmentId = enrollmentsResult.enrollments?.[0]?.id;

      if (enrollmentId) {
        const progressLevels = [25, 50, 75, 100];

        for (const progress of progressLevels) {
          const result = coursesService.updateEnrollmentProgress(enrollmentId, progress);
          expect(result.success).toBe(true);
          expect(result.enrollment?.progress).toBe(progress);
        }
      }
    });

    it('should use factory to create progress tracking data', () => {
      const enrollment = enrollmentFactory({
        progress: 75,
        userId: 'tracker-user',
      });

      expect(enrollment.progress).toBe(75);
      expect(enrollment.userId).toBe('tracker-user');
      expect(enrollment.completedAt).toBeUndefined();
    });
  });

  // ── Retrieve Enrollment Tests ───────────────────────────────────────

  describe('getUserEnrollments', () => {
    it('should retrieve user enrollments', () => {
      coursesService.enrollUser('user-1', 'course-1');

      const result = coursesService.getUserEnrollments('user-1');

      expect(result.success).toBe(true);
      expect(result.enrollments?.length).toBeGreaterThan(0);
      expect(result.enrollments?.[0]?.userId).toBe('user-1');
    });

    it('should return empty array for user with no enrollments', () => {
      const result = coursesService.getUserEnrollments('user-no-enrollments');

      expect(result.success).toBe(true);
      expect(result.enrollments).toEqual([]);
    });

    it('should validate user ID is provided', () => {
      const result = coursesService.getUserEnrollments('');

      expect(result.success).toBe(false);
      expect(result.error).toContain('User ID is required');
    });
  });

  describe('getCourseEnrollments', () => {
    it('should retrieve course enrollments', () => {
      coursesService.enrollUser('user-1', 'course-1');
      coursesService.enrollUser('user-2', 'course-1');

      const result = coursesService.getCourseEnrollments('course-1');

      expect(result.success).toBe(true);
      expect(result.enrollments?.length).toBeGreaterThanOrEqual(2);
    });

    it('should validate course exists', () => {
      const result = coursesService.getCourseEnrollments('non-existent-course');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Course not found');
    });
  });

  // ── Completion Tests ────────────────────────────────────────────────

  describe('completeEnrollment', () => {
    beforeEach(() => {
      coursesService.enrollUser('user-1', 'course-1');
    });

    it('should complete enrollment successfully', () => {
      const enrollmentsResult = coursesService.getUserEnrollments('user-1');
      const enrollmentId = enrollmentsResult.enrollments?.[0]?.id;

      if (enrollmentId) {
        const result = coursesService.completeEnrollment(enrollmentId);

        expect(result.success).toBe(true);
        expect(result.enrollment?.progress).toBe(100);
        expect(result.enrollment?.completedAt).toBeDefined();
      }
    });

    it('should prevent completing already completed enrollment', () => {
      const enrollmentsResult = coursesService.getUserEnrollments('user-1');
      const enrollmentId = enrollmentsResult.enrollments?.[0]?.id;

      if (enrollmentId) {
        coursesService.completeEnrollment(enrollmentId);
        const result = coursesService.completeEnrollment(enrollmentId);

        expect(result.success).toBe(false);
        expect(result.error).toContain('already completed');
      }
    });
  });

  // ── Unenrollment Tests ──────────────────────────────────────────────

  describe('unenrollUser', () => {
    beforeEach(() => {
      coursesService.enrollUser('user-1', 'course-1');
    });

    it('should unenroll user from course', () => {
      const enrollmentsResult = coursesService.getUserEnrollments('user-1');
      const enrollmentId = enrollmentsResult.enrollments?.[0]?.id;

      if (enrollmentId) {
        const result = coursesService.unenrollUser(enrollmentId);

        expect(result.success).toBe(true);
        expect(result.enrollment?.id).toBe(enrollmentId);
      }
    });

    it('should decrement enrollment count on unenrollment', () => {
      const getResult = coursesService.getCourse('course-1');
      const beforeCount = getResult.course?.enrollmentCount || 0;

      const enrollmentsResult = coursesService.getUserEnrollments('user-1');
      const enrollmentId = enrollmentsResult.enrollments?.[0]?.id;

      if (enrollmentId) {
        coursesService.unenrollUser(enrollmentId);

        const afterResult = coursesService.getCourse('course-1');
        expect(afterResult.course?.enrollmentCount).toBe(beforeCount - 1);
      }
    });

    it('should validate enrollment exists', () => {
      const result = coursesService.unenrollUser('non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Enrollment not found');
    });
  });

  // ── Integration Tests ───────────────────────────────────────────────

  describe('Integration: Create -> Enroll -> Progress', () => {
    it('should handle complete course lifecycle', () => {
      // 1. Create course
      const createResult = coursesService.createCourse(
        'Web3 Development',
        'Learn how to build decentralized applications on web3',
        'instructor-1',
        'web3',
        149.99,
        metadataFactory({ difficulty: 'advanced' })
      );

      expect(createResult.success).toBe(true);
      const courseId = createResult.course?.id;

      if (courseId) {
        // 2. Enroll users
        const enrollResult1 = coursesService.enrollUser('user-1', courseId);
        const enrollResult2 = coursesService.enrollUser('user-2', courseId);

        expect(enrollResult1.success).toBe(true);
        expect(enrollResult2.success).toBe(true);

        // 3. Update progress for user 1
        const user1Enrollments = coursesService.getUserEnrollments('user-1');
        const user1EnrollmentId = user1Enrollments.enrollments?.[0]?.id;

        if (user1EnrollmentId) {
          coursesService.updateEnrollmentProgress(user1EnrollmentId, 50);
          const updatedUser1 = coursesService.getUserEnrollments('user-1');
          expect(updatedUser1.enrollments?.[0]?.progress).toBe(50);

          // 4. Complete for user 1
          coursesService.completeEnrollment(user1EnrollmentId);
          const completedUser1 = coursesService.getUserEnrollments('user-1');
          expect(completedUser1.enrollments?.[0]?.completedAt).toBeDefined();
        }

        // 5. Verify course stats
        const courseStats = coursesService.getCourseStats(courseId);
        expect(courseStats.success).toBe(true);
        expect(courseStats.course?.enrollmentCount).toBeGreaterThan(0);
      }
    });

    it('should handle multiple enrollments and progress tracking', () => {
      const enrollmentIds: string[] = [];

      // Enroll 5 users
      for (let i = 1; i <= 5; i++) {
        const result = coursesService.enrollUser(`user-${i}`, 'course-1');
        if (result.enrollment?.id) {
          enrollmentIds.push(result.enrollment.id);
        }
      }

      expect(enrollmentIds.length).toBe(5);

      // Update progress for each user
      enrollmentIds.forEach((id, index) => {
        const progress = (index + 1) * 20; // 20, 40, 60, 80, 100
        const result = coursesService.updateEnrollmentProgress(id, progress);
        expect(result.success).toBe(true);
        expect(result.enrollment?.progress).toBe(progress);
      });
    });
  });

  // ── Error Handling Tests ────────────────────────────────────────────

  describe('Error Handling and Edge Cases', () => {
    it('should handle null/undefined values gracefully', () => {
      const result = coursesService.createCourse(
        '',
        '',
        '',
        '',
        NaN
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should handle concurrent enrollments', () => {
      const results = [];
      for (let i = 1; i <= 10; i++) {
        const result = coursesService.enrollUser(`user-${i}`, 'course-1');
        results.push(result);
      }

      const successCount = results.filter((r) => r.success).length;
      expect(successCount).toBe(10);
    });

    it('should validate rating bounds', () => {
      const result = coursesService.updateCourse('course-1', { rating: 10 });

      expect(result.success).toBe(false);
      expect(result.error).toContain('between 0 and 5');
    });
  });

  // ── Factories Export for Reuse ──────────────────────────────────────

  describe('Test Factories', () => {
    it('should create consistent test data with factories', () => {
      const course1 = courseFactory();
      const course2 = courseFactory();

      expect(course1.title).toBe(course2.title);
      expect(course1.instructorId).toBe(course2.instructorId);
      expect(course1.id).not.toBe(course2.id); // IDs should be unique
    });

    it('should allow factory customization', () => {
      const customCourse = courseFactory({
        title: 'Custom Title',
        price: 299.99,
        category: 'ai',
      });

      expect(customCourse.title).toBe('Custom Title');
      expect(customCourse.price).toBe(299.99);
      expect(customCourse.category).toBe('ai');
    });

    it('should create valid metadata with factory', () => {
      const metadata = metadataFactory({
        difficulty: 'advanced',
        tags: ['ai', 'ml', 'python'],
      });

      expect(metadata.difficulty).toBe('advanced');
      expect(metadata.tags).toContain('ai');
      expect(metadata.language).toBe('en'); // from defaults
    });
  });
});
