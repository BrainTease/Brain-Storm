import { runWithCorrelationId } from './correlation.store';
import { StructuredLoggerService } from './structured-logger.service';

describe('Issue #1630 structured request logging', () => {
  it('attaches the active request correlation ID to structured log metadata', async () => {
    const logger = new StructuredLoggerService();
    const winstonLogger = (logger as any).logger;
    const info = jest.spyOn(winstonLogger, 'info').mockImplementation(() => winstonLogger);

    await runWithCorrelationId('request-1630', async () => {
      logger.info('request handled', { route: '/v1/courses' });
    });

    expect(info).toHaveBeenCalledWith(
      'request handled',
      expect.objectContaining({
        requestId: expect.any(String),
        correlationId: 'request-1630',
        route: '/v1/courses',
      })
    );
    winstonLogger.close();
  });
});
