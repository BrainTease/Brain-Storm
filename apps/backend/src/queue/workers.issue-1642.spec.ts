import { EmailWorker } from './email.worker';
import { IndexingWorker } from './indexing.worker';
import {
  JOB_CLEANUP_EXPIRED,
  JOB_DELETE_FROM_INDEX,
  JOB_INDEX_COURSE,
  JOB_INDEX_LESSON,
  JOB_INDEX_POST,
  JOB_SEND_EMAIL,
} from './queue.constants';

describe('background queue processors (#1642)', () => {
  it('routes email and cleanup jobs to the email service', async () => {
    const email = {
      enqueue: jest.fn().mockResolvedValue(undefined),
      processQueue: jest.fn().mockResolvedValue(undefined),
    };
    const worker = new EmailWorker(email as any);
    await worker.process({
      name: JOB_SEND_EMAIL,
      id: 'e1',
      data: { to: 'a@b.test', subject: 'Hi', html: '<p>Hi</p>' },
    } as any);
    await worker.process({ name: JOB_CLEANUP_EXPIRED, id: 'e2', data: {} } as any);
    expect(email.enqueue).toHaveBeenCalledWith('a@b.test', 'Hi', '<p>Hi</p>');
    expect(email.processQueue).toHaveBeenCalledTimes(1);
  });

  it('routes every indexing job type to its matching search operation', async () => {
    const search = {
      indexCourse: jest.fn().mockResolvedValue(undefined),
      indexLesson: jest.fn().mockResolvedValue(undefined),
      indexPost: jest.fn().mockResolvedValue(undefined),
      deleteFromIndex: jest.fn().mockResolvedValue(undefined),
    };
    const worker = new IndexingWorker(search as any);
    const course = {
      id: 'c1',
      title: 'Course',
      description: '',
      level: 'beginner',
      durationHours: 1,
      isPublished: true,
    };
    const lesson = { id: 'l1', title: 'Lesson', content: '', moduleId: 'm1', durationMinutes: 10 };
    const post = { id: 'p1', title: 'Post', content: '', courseId: 'c1', userId: 'u1' };
    await worker.process({
      name: JOB_INDEX_COURSE,
      id: '1',
      data: { course, enrollmentCount: 4 },
    } as any);
    await worker.process({ name: JOB_INDEX_LESSON, id: '2', data: { lesson } } as any);
    await worker.process({ name: JOB_INDEX_POST, id: '3', data: { post } } as any);
    await worker.process({
      name: JOB_DELETE_FROM_INDEX,
      id: '4',
      data: { index: 'courses', id: 'c2' },
    } as any);
    expect(search.indexCourse).toHaveBeenCalledWith(course, 4);
    expect(search.indexLesson).toHaveBeenCalledWith(lesson);
    expect(search.indexPost).toHaveBeenCalledWith(post);
    expect(search.deleteFromIndex).toHaveBeenCalledWith('courses', 'c2');
  });
});
