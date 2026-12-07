import type { Prisma } from '@/generated/prisma/client';
import type { ReportTargetType } from '@/modules/report/domain/report';

export type ReportTarget = { targetType: ReportTargetType; targetId: string };

/**
 * Closes every open report of the targets (#71: „Rozhodnutí vyřídí všechna nahlášení“), by whom
 * and when: `resolved` after an intervention, `rejected` when dismissed. Inside the
 * intervention's transaction, so a deactivated event never stays in the queue as open.
 * Returns how many it closed.
 */
export const closeOpenReports = async (
  tx: Prisma.TransactionClient,
  targets: readonly ReportTarget[],
  status: 'resolved' | 'rejected',
  adminId: string,
  now: Date,
): Promise<number> => {
  if (targets.length === 0) return 0;
  const { count } = await tx.report.updateMany({
    where: {
      status: 'open',
      OR: targets.map(({ targetType, targetId }) => ({ targetType, targetId })),
    },
    data: { status, resolvedAt: now, resolvedById: adminId },
  });
  return count;
};

/**
 * The events whose open reports a block resolves (#71, Figma S-02b „…na profil a na nadcházející
 * akce se vyřídí“): the upcoming published events the user organizes – the ones the block cancels
 * or deactivates, so they leave the catalog. Reports on their groups, on the ratings they wrote
 * and on past events stay open: those stay visible, the superadmin decides on them („rozhodneš u
 * nich“, S-02ud).
 */
export const upcomingEventTargets = async (
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
): Promise<ReportTarget[]> => {
  const events = await tx.event.findMany({
    where: {
      organizerUserId: userId,
      status: 'published',
      startsAt: { gt: now },
    },
    select: { id: true },
  });
  return events.map(({ id }) => ({
    targetType: 'event' as const,
    targetId: id,
  }));
};
