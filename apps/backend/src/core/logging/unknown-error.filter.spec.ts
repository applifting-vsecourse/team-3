import {
  ArgumentsHost,
  ConsoleLogger,
  NotFoundException,
} from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { BaseExceptionFilter } from '@nestjs/core';
import { UnknownErrorFilter } from './unknown-error.filter';

function httpHost(locals: Record<string, unknown>) {
  const json = jest.fn();
  const response = {
    locals,
    headersSent: false,
    status: jest.fn().mockReturnThis(),
    json,
  };
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  return { host, response, json };
}

describe('UnknownErrorFilter (#51, review #614)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("logs a 500 with the request's ID, in production without the message", () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NODE_ENV: 'production',
    });
    const log = jest
      .spyOn(ConsoleLogger.prototype, 'error')
      .mockImplementation();
    const { host, response, json } = httpHost({ requestId: 'req-1' });
    const error = new TypeError('Cannot read person@example.com');

    new UnknownErrorFilter({} as HttpAdapterHost['httpAdapter']).catch(
      error,
      host,
    );

    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'http_error',
        requestId: 'req-1',
        error: 'TypeError',
      }),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain('person@');
    expect(response.status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
  });

  it("in production logs a Prisma error's code and frames, not its multi-line message", () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NODE_ENV: 'production',
    });
    const log = jest
      .spyOn(ConsoleLogger.prototype, 'error')
      .mockImplementation();
    const { host } = httpHost({ requestId: 'req-3' });
    // Prisma starts the message with a new line and quotes the query's values
    const error = Object.assign(
      new Error(
        '\nInvalid `prisma.user.create()` invocation:\n\n{\n  data: {\n    email: "person@example.com"\n  }\n}\n\nUnique constraint failed on the fields: (`email`)',
      ),
      { name: 'PrismaClientKnownRequestError', code: 'P2002' },
    );

    new UnknownErrorFilter({} as HttpAdapterHost['httpAdapter']).catch(
      error,
      host,
    );

    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'http_error',
        requestId: 'req-3',
        error: 'PrismaClientKnownRequestError',
        code: 'P2002',
        stack: expect.stringMatching(/^\s+at /),
      }),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain('person@');
    expect(JSON.stringify(log.mock.calls)).not.toContain('prisma.user');
  });

  it('leaves an HTTP exception to Nest as it was', () => {
    const log = jest
      .spyOn(ConsoleLogger.prototype, 'error')
      .mockImplementation();
    const nest = jest
      .spyOn(BaseExceptionFilter.prototype, 'catch')
      .mockImplementation();
    const { host } = httpHost({ requestId: 'req-2' });
    const error = new NotFoundException({ code: 'EVENT_NOT_FOUND' });

    new UnknownErrorFilter({} as HttpAdapterHost['httpAdapter']).catch(
      error,
      host,
    );

    expect(nest).toHaveBeenCalledWith(error, host);
    expect(log).not.toHaveBeenCalled();
  });

  it('an unknown route: a 404 with a code, as every other error', () => {
    const nest = jest
      .spyOn(BaseExceptionFilter.prototype, 'catch')
      .mockImplementation();
    const { host } = httpHost({ requestId: 'req-4' });

    // what Nest's router throws
    new UnknownErrorFilter({} as HttpAdapterHost['httpAdapter']).catch(
      new NotFoundException('Cannot GET /api/nic'),
      host,
    );

    const answered = nest.mock.calls[0][0] as NotFoundException;
    expect(answered.getStatus()).toBe(404);
    expect(answered.getResponse()).toMatchObject({ code: 'ROUTE_NOT_FOUND' });
  });
});
