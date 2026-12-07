import {
  ArgumentsHost,
  Catch,
  ConsoleLogger,
  HttpException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';

const logger = new ConsoleLogger('HTTP', { json: true });

/**
 * The stack without its first line in production: the frames say where, the
 * message may carry what a user sent (a Prisma error quotes the values).
 */
function stackOf(exception: unknown): string | undefined {
  if (!(exception instanceof Error) || exception.stack === undefined) {
    return undefined;
  }
  if (process.env.NODE_ENV !== 'production') {
    return exception.stack;
  }
  return exception.stack.split('\n').slice(1).join('\n');
}

/**
 * An error no handler turned into an HTTP answer: Nest's own handler prints it
 * as text without the request (#51, review #614). Here it is one JSON line with
 * the `X-Request-ID` the user got, so the ID from an error leads to its cause.
 * The answer stays Nest's 500. HTTP exceptions (4xx, deliberate 5xx) go on to
 * Nest unchanged; `http_request` already logs their status.
 */
@Catch()
export class UnknownErrorFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    if (
      host.getType() !== 'http' ||
      exception instanceof HttpException ||
      this.isHttpError(exception)
    ) {
      super.catch(exception, host);
      return;
    }
    const response = host.switchToHttp().getResponse<Response>();
    logger.error({
      event: 'http_error',
      requestId: (response.locals as { requestId?: string } | undefined)
        ?.requestId,
      error: exception instanceof Error ? exception.name : typeof exception,
      stack: stackOf(exception),
    });
    if (!response.headersSent) {
      response
        .status(500)
        .json({ statusCode: 500, message: 'Internal server error' });
    }
  }
}
