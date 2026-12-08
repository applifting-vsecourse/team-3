import type { Prisma } from '@/generated/prisma/client';
import type { ReportTargetType } from '@/modules/report/domain/report';

export type ReportTarget = { targetType: ReportTargetType; targetId: string };

/**
 * Closes every open report of the targets (#71: „Rozhodnutí vyřídí všechna nahlášení“), by whom,
 * when and why (#596, `resolutionNote`: the dismissal's reason if written, or the intervention's):
 * `resolved` after an intervention, `rejected` when dismissed. Inside the intervention's
 * transaction, so a deactivated event never stays in the queue as open. Returns how many it closed.
 */
export const closeOpenReports = async (
  tx: Prisma.TransactionClient,
  targets: readonly ReportTarget[],
  status: 'resolved' | 'rejected',
  adminId: string,
  now: Date,
  note: string | null,
): Promise<number> => {
  if (targets.length === 0) return 0;
  const { count } = await tx.report.updateMany({
    where: {
      status: 'open',
      OR: targets.map(({ targetType, targetId }) => ({ targetType, targetId })),
    },
    data: {
      status,
      resolvedAt: now,
      resolvedById: adminId,
      resolutionNote: note,
    },
  });
  return count;
};
