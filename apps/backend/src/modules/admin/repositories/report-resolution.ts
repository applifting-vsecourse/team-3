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
 * The open reported targets a user answers for (#71, Figma S-02ud: „…nebo blokací vyřídíš
 * všechna“): the events they organize, the groups they run, the ratings they wrote (a
 * participant's rating is written by the event's organizer). As „Akce a lidé“ counts them.
 */
export const answeredOpenTargets = async (
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<ReportTarget[]> => {
  const open = await tx.report.findMany({
    where: {
      status: 'open',
      targetType: { in: ['event', 'group', 'rating', 'participant_rating'] },
    },
    select: { targetType: true, targetId: true },
    distinct: ['targetType', 'targetId'],
  });
  const ids = (type: ReportTargetType): string[] =>
    open.filter((ref) => ref.targetType === type).map((ref) => ref.targetId);
  if (open.length === 0) return [];
  const [events, groups, ratings, participantRatings] = await Promise.all([
    tx.event.findMany({
      where: { id: { in: ids('event') }, organizerUserId: userId },
      select: { id: true },
    }),
    tx.groupMember.findMany({
      where: {
        groupId: { in: ids('group') },
        userId,
        role: 'admin',
        status: 'active',
      },
      select: { groupId: true },
    }),
    tx.rating.findMany({
      where: { id: { in: ids('rating') }, userId },
      select: { id: true },
    }),
    tx.participantRating.findMany({
      where: {
        id: { in: ids('participant_rating') },
        event: { organizerUserId: userId },
      },
      select: { id: true },
    }),
  ]);
  return [
    ...events.map(({ id }) => ({ targetType: 'event' as const, targetId: id })),
    ...groups.map(({ groupId }) => ({
      targetType: 'group' as const,
      targetId: groupId,
    })),
    ...ratings.map(({ id }) => ({
      targetType: 'rating' as const,
      targetId: id,
    })),
    ...participantRatings.map(({ id }) => ({
      targetType: 'participant_rating' as const,
      targetId: id,
    })),
  ];
};
