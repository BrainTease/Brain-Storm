import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { GlobalExceptionFilter } from './global-exception.filter';

describe('Issue #1629 global error contract', () => {
  it('returns the same error envelope for a Nest HTTP exception', () => {
    const status = jest.fn().mockReturnValue({ json: jest.fn() });
    const json = status.mock.results[0]?.value?.json ?? jest.fn();
    status.mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status, json }),
        getRequest: () => ({ url: '/v1/courses' }),
      }),
    } as unknown as ArgumentsHost;

    new GlobalExceptionFilter().catch(
      new (require('@nestjs/common').BadRequestException)('Invalid input'),
      host
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: expect.any(String),
        message: expect.any(String),
        details: expect.any(Object),
        timestamp: expect.any(String),
      })
    );
  });
});
