import { Prisma } from '@/generated/prisma/client';

/** A write lost a race for a unique key: for repositories, never above them. */
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';
