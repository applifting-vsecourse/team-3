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
  // a request the client gave up on gets only `close` (review #614); once either way
  let logged = false;
  const log = (aborted: boolean): void => {
    if (logged) return;
    logged = true;
    logger.log({
      event: 'http_request',
      requestId,
      method: request.method,
      statusCode: response.statusCode,
      ...(aborted ? { aborted: true } : {}),
    });
  };
  response.once('finish', () => log(false));
  response.once('close', () => log(!response.writableFinished));
  next();
}
