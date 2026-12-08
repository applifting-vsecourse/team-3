import { EventEmitter } from 'node:events';
import { ConsoleLogger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { mock } from 'jest-mock-extended';
import { requestLogging } from './request-logging';

describe('requestLogging', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('correlates the response and log without recording request data', () => {
    const log = jest.spyOn(ConsoleLogger.prototype, 'log').mockImplementation();
    const request = mock<Request>({
      method: 'POST',
      originalUrl: '/api/resource?email=person@example.test',
      ip: '192.0.2.1',
      headers: { 'x-request-id': 'untrusted-input' },
      body: { email: 'person@example.test' },
    });
    const setHeader = jest.fn<void, [string, string]>();
    const response = Object.assign(new EventEmitter(), {
      setHeader,
      statusCode: 503,
      locals: {} as Record<string, unknown>,
    });
    const next = jest.fn();

    requestLogging(request, response as unknown as Response, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();

    expect(setHeader).toHaveBeenCalledWith(
      'X-Request-ID',
      expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      ),
    );
    // the error log finds the same ID (UnknownErrorFilter, review #614)
    expect(response.locals.requestId).toBe(setHeader.mock.calls[0][1]);
    response.emit('finish');
    response.emit('finish');
    response.emit('close');

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith({
      event: 'http_request',
      requestId: setHeader.mock.calls[0][1],
      method: 'POST',
      statusCode: 503,
    });
  });

  it('logs a request the client aborted (only `close`) once, as aborted (review #614)', () => {
    const log = jest.spyOn(ConsoleLogger.prototype, 'log').mockImplementation();
    const setHeader = jest.fn<void, [string, string]>();
    const response = Object.assign(new EventEmitter(), {
      setHeader,
      statusCode: 200,
      writableFinished: false,
      locals: {} as Record<string, unknown>,
    });

    requestLogging(
      mock<Request>({ method: 'GET' }),
      response as unknown as Response,
      jest.fn(),
    );
    response.emit('close');
    response.emit('finish');

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith({
      event: 'http_request',
      requestId: setHeader.mock.calls[0][1],
      method: 'GET',
      statusCode: 200,
      aborted: true,
    });
  });
});
