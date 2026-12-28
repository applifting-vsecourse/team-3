import {
  ArgumentsHost,
  Catch,
  ConsoleLogger,
  HttpException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import { errorDetails } from './error-details';

const logger = new ConsoleLogger('HTTP', { json: true });

/**
 * An error no handler turned into an HTTP answer: Nest's own handler prints it
 * as text without the request (#51, review #614). Here it is one JSON line with
 * the `X-Request-ID` the user got, so the ID from an error leads to its cause.
 * The answer is a 500 with a `code`, as every other error. HTTP exceptions (4xx, deliberate 5xx) go on to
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
      ...errorDetails(exception),
    });
    if (!response.headersSent) {
      response
        .status(500)
        .json({ code: 'INTERNAL_ERROR', message: 'Internal server error' });
    }
  }
}
