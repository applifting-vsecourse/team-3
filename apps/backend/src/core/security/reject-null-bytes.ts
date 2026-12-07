import type { NextFunction, Request, Response } from 'express';

const ENCODED_NUL = /%00/i;

const hasNul = (value: unknown, depth = 0): boolean => {
  if (typeof value === 'string') return value.includes('\u0000');
  // the API's bodies are shallow; a deeper one is no input of ours
  if (depth > 20 || value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(
    ([key, item]) => key.includes('\u0000') || hasNul(item, depth + 1),
  );
};

/**
 * A NUL byte in the path, the query or a JSON string is refused with 400 before any
 * route (QA-A066). Postgres can't store it in text ("invalid byte sequence for encoding
 * UTF8: 0x00"), so `/api/users/%00` used to end as a 500 that nobody can fix; OWASP ASVS
 * V5.1 wants invalid input refused at the boundary. No real client sends one.
 */
export const rejectNullBytes =
  () =>
  (req: Request, res: Response, next: NextFunction): void => {
    if (
      ENCODED_NUL.test(req.originalUrl) ||
      hasNul(req.originalUrl) ||
      hasNul(req.body)
    ) {
      res.status(400).json({
        statusCode: 400,
        code: 'INVALID_CHARACTER',
        message: 'Požadavek obsahuje neplatný znak.',
      });
      return;
    }
    next();
  };
