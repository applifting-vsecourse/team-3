import type { NextFunction, Request, Response } from 'express';
import { rejectNullBytes } from './reject-null-bytes';

const run = (
  originalUrl: string,
  body?: unknown,
): { passed: boolean; status?: number; body?: unknown } => {
  let status: number | undefined;
  let sent: unknown;
  const res = {
    status: (code: number) => {
      status = code;
      return res;
    },
    json: (payload: unknown) => {
      sent = payload;
      return res;
    },
  } as unknown as Response;
  const next = jest.fn() as NextFunction;
  rejectNullBytes()({ originalUrl, body } as Request, res, next);
  return {
    passed: (next as jest.Mock).mock.calls.length === 1,
    status,
    body: sent,
  };
};

describe('rejectNullBytes (QA-A066)', () => {
  it('refuses a NUL in the path or the query with 400, not a 500 from Postgres', () => {
    for (const url of [
      '/api/users/%00',
      '/api/events/a%00b',
      '/api/localities?query=%00',
      '/api/groups/x/events?tab=%00',
    ]) {
      expect(run(url)).toEqual({
        passed: false,
        status: 400,
        body: {
          statusCode: 400,
          code: 'INVALID_CHARACTER',
          message: 'Požadavek obsahuje neplatný znak.',
        },
      });
    }
  });

  it('refuses a NUL anywhere in the JSON body, keys included', () => {
    expect(run('/api/events', { title: 'Volejbal\u0000' }).status).toBe(400);
    expect(run('/api/events', { tags: [{ name: 'a\u0000' }] }).status).toBe(
      400,
    );
    expect(run('/api/events', { ['k\u0000']: 1 }).status).toBe(400);
  });

  it('lets everything else through, a percent sign and 100 included', () => {
    expect(run('/api/events?q=100%25').passed).toBe(true);
    expect(run('/api/events?q=%2500').passed).toBe(true);
    expect(
      run('/api/events', { title: 'Volejbal', capacity: 8, note: null }).passed,
    ).toBe(true);
  });
});
