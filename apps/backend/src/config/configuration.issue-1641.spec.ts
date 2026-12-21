import { randomBytes } from 'crypto';
import configuration from './configuration';
import { validationSchema } from './validation.schema';

// Generated per run so no JWT secret literal is committed (#1705).
const TEST_JWT_SECRET = randomBytes(32).toString('hex');

describe('typed configuration validation (#1641)', () => {
  it('maps validated environment values into typed nested configuration', () => {
    const { value, error } = validationSchema.validate(
      {
        DATABASE_HOST: 'db.internal',
        DATABASE_USER: 'app',
        DATABASE_PASSWORD: 'secret',
        DATABASE_NAME: 'brainstorm',
        JWT_SECRET: 'this-is-a-long-enough-secret',
        REDIS_URL: 'redis://cache:6379',
        STELLAR_SECRET_KEY: 'SXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
        EMAIL_HOST: 'smtp.example.com',
        EMAIL_USER: 'mailer@example.com',
        EMAIL_PASS: 'mail-secret',
        PORT: '4100',
        DB_POOL_MAX: '32',
        INDEXER_POLL_INTERVAL_MS: '2500',
        RATE_LIMIT_ADMIN: '7000',
        CORS_ORIGINS: 'https://app.example.com,https://admin.example.com',
      },
      { abortEarly: false }
    );

    expect(error).toBeUndefined();
    const originalEnv = { ...process.env };
    try {
      Object.assign(process.env, value);
      const config = configuration();
      expect(config.port).toBe(4100);
      expect(config.database).toEqual(
        expect.objectContaining({ host: 'db.internal', username: 'app', name: 'brainstorm' })
      );
      expect(config.redis.url).toBe('redis://cache:6379');
      expect(config.dbPool.max).toBe(32);
      expect(config.stellar.indexerPollIntervalMs).toBe(2500);
      expect(config.rateLimit.admin).toBe(7000);
      expect(config.cors.origins).toEqual(['https://app.example.com', 'https://admin.example.com']);
    } finally {
      for (const key of Object.keys(process.env))
        if (!(key in originalEnv)) delete process.env[key];
      Object.assign(process.env, originalEnv);
    }
  });

  it('rejects malformed typed settings before configuration is consumed', () => {
    const { error } = validationSchema.validate(
      {
        DATABASE_HOST: 'localhost',
        DATABASE_USER: 'app',
        DATABASE_PASSWORD: 'secret',
        DATABASE_NAME: 'db',
        JWT_SECRET: 'this-is-a-long-enough-secret',
        REDIS_URL: 'redis://localhost:6379',
        STELLAR_SECRET_KEY: 'SXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
        EMAIL_HOST: 'smtp.example.com',
        EMAIL_USER: 'mailer@example.com',
        EMAIL_PASS: 'secret',
        PORT: 'not-a-port',
      },
      { abortEarly: false }
    );
    expect(error).toBeDefined();
    expect(error!.details.some(({ path }) => path.includes('PORT'))).toBe(true);
  });
});
