import { randomUUID } from 'node:crypto';
import { ConsoleLogger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new ConsoleLogger('HTTP', { json: true });

export function requestLogging(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const requestId = randomUUID();
  response.setHeader('X-Request-ID', requestId);
  // the error log names the same request (UnknownErrorFilter, review #614)
  response.locals = { ...response.locals, requestId };
  response.once('finish', () => {
    logger.log({
      event: 'http_request',
      requestId,
      method: request.method,
      statusCode: response.statusCode,
    });
  });
  next();
}
