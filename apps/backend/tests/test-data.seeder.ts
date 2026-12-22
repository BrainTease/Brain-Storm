import { DataSource } from 'typeorm';
import {
  UserFactory,
  CourseFactory,
  EnrollmentFactory,
  CredentialFactory,
  ProgressFactory,
} from './factories';

export class TestDataSeeder {
  constructor(private dataSource: DataSource) {}

  async seedUsers(count: number = 10) {
    const users = UserFactory.createMany(count);
    const userRepo = this.dataSource.getRepository('User');
    return userRepo.save(users);
  }

  async seedCourses(count: number = 5) {
    const courses = CourseFactory.createMany(count);
    const courseRepo = this.dataSource.getRepository('Course');
    return courseRepo.save(courses);
  }

  async seedEnrollments(userIds: string[], courseIds: string[]) {
    const enrollments = [];
    for (const userId of userIds) {
      for (const courseId of courseIds) {
        enrollments.push(EnrollmentFactory.create({ userId, courseId }));
      }
    }
    const enrollmentRepo = this.dataSource.getRepository('Enrollment');
    return enrollmentRepo.save(enrollments);
  }

  /**
   * Seed issued credentials linking users to the courses they completed (#1684).
   * Built with CredentialFactory so suites stop hand-rolling record literals.
   */
  async seedCredentials(userIds: string[], courseIds: string[]) {
    const credentials = [];
    for (const userId of userIds) {
      for (const courseId of courseIds) {
        credentials.push(
          CredentialFactory.create({ userId, courseId, status: 'issued' })
        );
      }
    }
    const credentialRepo = this.dataSource.getRepository('Credential');
    return credentialRepo.save(credentials);
  }

  /**
   * Seed progress records for enrolled learners (#1684). Completed courses get
   * progressPct 100/completed true so progress assertions have realistic data.
   */
  async seedProgress(userIds: string[], courseIds: string[]) {
    const progress = [];
    for (const userId of userIds) {
      for (const courseId of courseIds) {
        progress.push(
          ProgressFactory.create({ userId, courseId, progressPct: 100, completed: true })
        );
      }
    }
    const progressRepo = this.dataSource.getRepository('Progress');
    return progressRepo.save(progress);
  }

  async cleanup() {
    const entities = this.dataSource.entityMetadatas;
    for (const entity of entities) {
      const repo = this.dataSource.getRepository(entity.name);
      await repo.query(`TRUNCATE TABLE "${entity.tableName}" CASCADE`);
    }
  }
}
