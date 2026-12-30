import type { Prisma } from '@/generated/prisma/client';

/**
 * The events' own locks, always in id order, so two transactions over the same events wait for
 * each other instead of deadlocking (docs/adr/0001-zamek-akce.md). An `UPDATE` over several
 * events locks them in whatever order it finds them: take these before it. After the locks of
 * the group and the user.
 */
export const lockEvents = async (
  tx: Prisma.TransactionClient,
  eventIds: string[],
): Promise<void> => {
  for (const id of [...new Set(eventIds)].sort()) {
    await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${id} FOR UPDATE`;
  }
};
