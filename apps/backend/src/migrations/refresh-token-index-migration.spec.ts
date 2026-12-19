import { QueryRunner, TableIndex } from 'typeorm';
import { AddRefreshTokenIndexes1760000000002 } from './1760000000002-AddRefreshTokenIndexes';

describe('AddRefreshTokenIndexes1760000000002', () => {
  it('creates the user and revoked composite index and removes it on rollback', async () => {
    const queryRunner = {
      createIndex: jest.fn().mockResolvedValue(undefined),
      dropIndex: jest.fn().mockResolvedValue(undefined),
    } as unknown as QueryRunner;
    const migration = new AddRefreshTokenIndexes1760000000002();

    await migration.up(queryRunner);

    expect(queryRunner.createIndex).toHaveBeenCalledTimes(1);
    const [table, index] = (queryRunner.createIndex as jest.Mock).mock.calls[0] as [
      string,
      TableIndex,
    ];
    expect(table).toBe('refresh_tokens');
    expect(index).toMatchObject({
      name: 'IDX_REFRESH_TOKENS_USER_REVOKED',
      columnNames: ['userId', 'revoked'],
    });

    await migration.down(queryRunner);

    expect(queryRunner.dropIndex).toHaveBeenCalledWith(
      'refresh_tokens',
      'IDX_REFRESH_TOKENS_USER_REVOKED'
    );
  });
});
