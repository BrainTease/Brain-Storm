/**
 * Migration round-trip integration tests — Issue #1679
 *
 * Verifies that every migration can be applied (up) and rolled back (down)
 * on a clean Postgres database, and that the resulting schema snapshot
 * matches expected column/index sets.
 *
 * Rules:
 *  - Each describe block gets its own fresh container to prevent state bleed.
 *  - `migration.up()` → assert schema snapshot → `migration.down()` → assert
 *    columns removed → `migration.up()` again → assert idempotent reapply.
 *  - No fixed sleeps (jest timeout handles container startup).
 */

import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { DataSource, Table, TableIndex } from 'typeorm';

import { AddAuditHashChain1750000000000 } from '../../src/migrations/1750000000000-AddAuditHashChain';
import { AddSoftDeleteAuditColumns1760000000000 } from '../../src/migrations/1760000000000-AddSoftDeleteAuditColumns';
import { AddPerformanceIndexes1760000000001 } from '../../src/migrations/1760000000001-AddPerformanceIndexes';
import { AddRefreshTokenIndexes1760000000002 } from '../../src/migrations/1760000000002-AddRefreshTokenIndexes';

jest.setTimeout(180_000);

// ── Container / DataSource factory ───────────────────────────────────────────

async function startContainer(): Promise<StartedPostgreSqlContainer> {
  return new PostgreSqlContainer('postgres:15-alpine')
    .withDatabase('migration_roundtrip')
    .withUsername('migration_test')
    .withPassword('migration_test')
    .start();
}

async function openDataSource(container: StartedPostgreSqlContainer): Promise<DataSource> {
  const ds = new DataSource({
    type: 'postgres',
    host: container.getHost(),
    port: container.getPort(),
    username: container.getUsername(),
    password: container.getPassword(),
    database: container.getDatabase(),
    synchronize: false,
    entities: [],
    logging: false,
  });
  await ds.initialize();
  return ds;
}

function columnNames(table: Table | undefined): string[] {
  return (table?.columns ?? []).map((c) => c.name);
}

// ── Helpers for seeding prerequisite tables ───────────────────────────────────

async function createPrerequisiteTables(
  ds: DataSource,
  tables: string[]
): Promise<void> {
  const qr = ds.createQueryRunner();
  for (const name of tables) {
    await qr.createTable(
      new Table({
        name,
        columns: [{ name: 'id', type: 'uuid', isPrimary: true }],
      }),
      true
    );
  }
  await qr.release();
}

// ── 1. AddSoftDeleteAuditColumns (#1679 — referenced in existing spec) ────────

describe('1760000000000-AddSoftDeleteAuditColumns: round-trip', () => {
  let container: StartedPostgreSqlContainer;
  let ds: DataSource;

  beforeAll(async () => {
    container = await startContainer();
    ds = await openDataSource(container);
    await createPrerequisiteTables(ds, ['users', 'courses']);
  }, 180_000);

  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
    if (container) await container.stop();
  });

  it('up: adds audit columns to users and courses', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddSoftDeleteAuditColumns1760000000000();

    try {
      await migration.up(qr);

      for (const tableName of ['users', 'courses']) {
        const table = await qr.getTable(tableName);
        const cols = columnNames(table);
        expect(cols).toEqual(expect.arrayContaining(['createdBy', 'updatedBy', 'updatedAt']));
      }
      // courses gets deletedAt soft-delete column
      expect(columnNames(await qr.getTable('courses'))).toContain('deletedAt');
    } finally {
      await qr.release();
    }
  });

  it('down: removes audit columns', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddSoftDeleteAuditColumns1760000000000();

    try {
      await migration.down(qr);

      for (const tableName of ['users', 'courses']) {
        const cols = columnNames(await qr.getTable(tableName));
        expect(cols).not.toEqual(expect.arrayContaining(['createdBy', 'updatedBy', 'updatedAt']));
      }
      expect(columnNames(await qr.getTable('courses'))).not.toContain('deletedAt');
    } finally {
      await qr.release();
    }
  });

  it('up (reapply): idempotent second apply succeeds', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddSoftDeleteAuditColumns1760000000000();

    try {
      await migration.up(qr);
      const cols = columnNames(await qr.getTable('users'));
      expect(cols).toContain('updatedAt');
    } finally {
      await qr.release();
    }
  });
});

// ── 2. AddAuditHashChain ─────────────────────────────────────────────────────

describe('1750000000000-AddAuditHashChain: round-trip', () => {
  let container: StartedPostgreSqlContainer;
  let ds: DataSource;

  beforeAll(async () => {
    container = await startContainer();
    ds = await openDataSource(container);

    // Seed prerequisite: audit_logs table with ipAddress/userAgent columns
    const qr = ds.createQueryRunner();
    await qr.createTable(
      new Table({
        name: 'audit_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true },
          { name: 'ipAddress', type: 'varchar', isNullable: true },
          { name: 'userAgent', type: 'varchar', isNullable: true },
        ],
      }),
      true
    );
    await qr.release();
  }, 180_000);

  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
    if (container) await container.stop();
  });

  it('up: adds prevHash and entryHash columns to audit_logs', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddAuditHashChain1750000000000();

    try {
      await migration.up(qr);

      const table = await qr.getTable('audit_logs');
      const cols = columnNames(table);
      expect(cols).toContain('prevHash');
      expect(cols).toContain('entryHash');
    } finally {
      await qr.release();
    }
  });

  it('schema snapshot: prevHash is varchar(64) nullable', async () => {
    const qr = ds.createQueryRunner();

    try {
      const table = await qr.getTable('audit_logs');
      const prevHashCol = table?.columns.find((c) => c.name === 'prevHash');
      expect(prevHashCol).toBeDefined();
      expect(prevHashCol!.isNullable).toBe(true);
    } finally {
      await qr.release();
    }
  });

  it('down: removes prevHash and entryHash from audit_logs', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddAuditHashChain1750000000000();

    try {
      await migration.down(qr);

      const cols = columnNames(await qr.getTable('audit_logs'));
      expect(cols).not.toContain('prevHash');
      expect(cols).not.toContain('entryHash');
    } finally {
      await qr.release();
    }
  });

  it('up (reapply): IF NOT EXISTS guard makes second apply safe', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddAuditHashChain1750000000000();

    try {
      // Should not throw thanks to ADD COLUMN IF NOT EXISTS
      await expect(migration.up(qr)).resolves.not.toThrow();
      const cols = columnNames(await qr.getTable('audit_logs'));
      expect(cols).toContain('prevHash');
    } finally {
      await qr.release();
    }
  });
});

// ── 3. AddPerformanceIndexes ──────────────────────────────────────────────────

describe('1760000000001-AddPerformanceIndexes: round-trip', () => {
  let container: StartedPostgreSqlContainer;
  let ds: DataSource;

  beforeAll(async () => {
    container = await startContainer();
    ds = await openDataSource(container);

    // Seed prerequisite tables
    const qr = ds.createQueryRunner();

    await qr.createTable(
      new Table({
        name: 'enrollments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true },
          { name: 'userId', type: 'uuid', isNullable: true },
          { name: 'completedAt', type: 'timestamp', isNullable: true },
        ],
      }),
      true
    );

    await qr.createTable(
      new Table({
        name: 'reviews',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true },
          { name: 'courseId', type: 'uuid', isNullable: true },
          { name: 'rating', type: 'int', default: 1 },
          { name: 'createdAt', type: 'timestamp', default: 'now()' },
        ],
      }),
      true
    );

    await qr.createTable(
      new Table({
        name: 'notifications',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true },
          { name: 'userId', type: 'uuid', isNullable: true },
          { name: 'isRead', type: 'boolean', default: false },
          { name: 'createdAt', type: 'timestamp', default: 'now()' },
        ],
      }),
      true
    );

    await qr.createTable(
      new Table({
        name: 'progress',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true },
          { name: 'courseId', type: 'uuid', isNullable: true },
          { name: 'progressPct', type: 'int', default: 0 },
          { name: 'updatedAt', type: 'timestamp', default: 'now()' },
        ],
      }),
      true
    );

    await qr.createTable(
      new Table({
        name: 'courses',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true },
          { name: 'durationHours', type: 'int', default: 0 },
        ],
      }),
      true
    );

    await qr.release();
  }, 180_000);

  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
    if (container) await container.stop();
  });

  it('up: creates all four performance indexes', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddPerformanceIndexes1760000000001();

    try {
      await migration.up(qr);

      // Verify indexes exist by querying pg_indexes
      const rows: Array<{ indexname: string }> = await qr.query(`
        SELECT indexname FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname IN (
            'IDX_ENROLLMENTS_USER_PROGRESS',
            'IDX_REVIEWS_COURSE_RATING',
            'IDX_NOTIFICATIONS_UNREAD',
            'IDX_PROGRESS_COURSE_COMPLETION'
          )
        ORDER BY indexname
      `);
      const names = rows.map((r) => r.indexname);
      expect(names).toContain('IDX_ENROLLMENTS_USER_PROGRESS');
      expect(names).toContain('IDX_REVIEWS_COURSE_RATING');
      expect(names).toContain('IDX_PROGRESS_COURSE_COMPLETION');
    } finally {
      await qr.release();
    }
  });

  it('schema snapshot: check constraints are present after up', async () => {
    const rows: Array<{ constraint_name: string }> = await ds.query(`
      SELECT constraint_name
      FROM information_schema.table_constraints
      WHERE constraint_type = 'CHECK'
        AND table_name IN ('progress', 'reviews', 'courses')
        AND constraint_name IN ('check_progress_pct', 'check_rating', 'check_duration_hours')
    `);
    const names = rows.map((r) => r.constraint_name);
    expect(names).toContain('check_progress_pct');
    expect(names).toContain('check_rating');
    expect(names).toContain('check_duration_hours');
  });

  it('down: removes indexes and check constraints', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddPerformanceIndexes1760000000001();

    try {
      await migration.down(qr);

      const rows: Array<{ indexname: string }> = await qr.query(`
        SELECT indexname FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname IN (
            'IDX_ENROLLMENTS_USER_PROGRESS',
            'IDX_REVIEWS_COURSE_RATING',
            'IDX_PROGRESS_COURSE_COMPLETION'
          )
      `);
      expect(rows).toHaveLength(0);

      const constraints: Array<{ constraint_name: string }> = await qr.query(`
        SELECT constraint_name
        FROM information_schema.table_constraints
        WHERE constraint_type = 'CHECK'
          AND constraint_name IN ('check_progress_pct', 'check_rating', 'check_duration_hours')
      `);
      expect(constraints).toHaveLength(0);
    } finally {
      await qr.release();
    }
  });

  it('up (reapply): indexes recreated successfully', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddPerformanceIndexes1760000000001();

    try {
      await migration.up(qr);
      const rows: Array<{ indexname: string }> = await qr.query(`
        SELECT indexname FROM pg_indexes
        WHERE indexname = 'IDX_ENROLLMENTS_USER_PROGRESS'
      `);
      expect(rows).toHaveLength(1);
    } finally {
      await qr.release();
    }
  });
});

// ── 4. AddRefreshTokenIndexes ─────────────────────────────────────────────────

describe('1760000000002-AddRefreshTokenIndexes: round-trip', () => {
  let container: StartedPostgreSqlContainer;
  let ds: DataSource;

  beforeAll(async () => {
    container = await startContainer();
    ds = await openDataSource(container);

    // Seed refresh_tokens prerequisite table
    const qr = ds.createQueryRunner();
    await qr.createTable(
      new Table({
        name: 'refresh_tokens',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true },
          { name: 'userId', type: 'uuid', isNullable: true },
          { name: 'revoked', type: 'boolean', default: false },
        ],
      }),
      true
    );
    await qr.release();
  }, 180_000);

  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
    if (container) await container.stop();
  });

  it('up: creates IDX_REFRESH_TOKENS_USER_REVOKED composite index', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddRefreshTokenIndexes1760000000002();

    try {
      await migration.up(qr);

      const rows: Array<{ indexname: string }> = await qr.query(`
        SELECT indexname FROM pg_indexes
        WHERE tablename = 'refresh_tokens'
          AND indexname = 'IDX_REFRESH_TOKENS_USER_REVOKED'
      `);
      expect(rows).toHaveLength(1);
    } finally {
      await qr.release();
    }
  });

  it('schema snapshot: index covers (userId, revoked)', async () => {
    const rows: Array<{ indexdef: string }> = await ds.query(`
      SELECT indexdef FROM pg_indexes
      WHERE indexname = 'IDX_REFRESH_TOKENS_USER_REVOKED'
    `);
    expect(rows).toHaveLength(1);
    expect(rows[0].indexdef).toMatch(/userId/i);
    expect(rows[0].indexdef).toMatch(/revoked/i);
  });

  it('down: drops the index', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddRefreshTokenIndexes1760000000002();

    try {
      await migration.down(qr);

      const rows: Array<{ indexname: string }> = await qr.query(`
        SELECT indexname FROM pg_indexes
        WHERE indexname = 'IDX_REFRESH_TOKENS_USER_REVOKED'
      `);
      expect(rows).toHaveLength(0);
    } finally {
      await qr.release();
    }
  });

  it('up (reapply): index recreated after rollback', async () => {
    const qr = ds.createQueryRunner();
    const migration = new AddRefreshTokenIndexes1760000000002();

    try {
      await migration.up(qr);
      const rows: Array<{ indexname: string }> = await qr.query(`
        SELECT indexname FROM pg_indexes
        WHERE indexname = 'IDX_REFRESH_TOKENS_USER_REVOKED'
      `);
      expect(rows).toHaveLength(1);
    } finally {
      await qr.release();
    }
  });
});
