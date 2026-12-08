const CODE = /^[A-Z][A-Z0-9_]{1,39}$/;

/**
 * What a log may say about an unexpected error (#51, review #614): its name, a
 * fixed code (Prisma's `P2002`, nodemailer's `EAUTH`) and the stack. In
 * production only the stack's frames: the message before them can span lines
 * and quote what a user sent (Prisma prints the query with its values).
 */
export function errorDetails(error: unknown): {
  error: string;
  code?: string;
  stack?: string;
} {
  if (!(error instanceof Error)) {
    return { error: typeof error };
  }
  const { code } = error as { code?: unknown };
  const stack =
    process.env.NODE_ENV === 'production'
      ? error.stack
          ?.split('\n')
          .filter((line) => /^\s+at /.test(line))
          .join('\n')
      : error.stack;
  return {
    error: error.name,
    ...(typeof code === 'string' && CODE.test(code) ? { code } : {}),
    stack,
  };
}
