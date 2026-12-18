import { QueryRunner, TableIndex } from 'typeorm';
import { AddPerformanceIndexes1760000000001 } from './1760000000001-AddPerformanceIndexes';

describe('AddPerformanceIndexes1760000000001', () => {
  it('adds the enrollment lookup index on user and completion fields', async () => {
    const queryRunner = {
      createIndex: jest.fn().mockResolvedValue(undefined),
      query: jest.fn().mockResolvedValue(undefined),
    } as unknown as QueryRunner;

    await new AddPerformanceIndexes1760000000001().up(queryRunner);

    const enrollmentIndex = (queryRunner.createIndex as jest.Mock).mock.calls.find(
      ([table]) => table === 'enrollments'
    )?.[1] as TableIndex | undefined;

    expect(enrollmentIndex).toMatchObject({
      name: 'IDX_ENROLLMENTS_USER_PROGRESS',
      columnNames: ['userId', 'completedAt'],
    });
  });
});
