import type { Prisma } from '@/generated/prisma/client';
import {
  endEventPromotions,
  refundEventToppings,
} from '@/modules/premium/repositories/topping-refund';

/** Which events: one, several, or a whole group's. */
type Which = Pick<Prisma.EventWhereInput, 'id' | 'groupId'>;

/** What a cancelled event looks like, whoever cancels it: with a reason and no longer topped. */
const cancelled = (
  reason: string,
  now: Date,
): Prisma.EventUpdateManyMutationInput => ({
  status: 'cancelled',
  cancelReason: reason,
  cancelledAt: now,
  promotedUntil: null,
});

/**
 * The one way an upcoming published event is cancelled: by its organizer, with a deactivated
 * group, or with a blocked organizer. Its running topping goes back, its promotion only if
 * nobody heard of it yet.
 * One statement reads and writes, so an event cancelled meanwhile is neither written nor
 * returned: the ids are those whose people should hear of it. Runs on the caller's transaction,
 * so the cancellation holds or falls with what caused it.
 */
export const cancelPublishedEvents = async (
  tx: Prisma.TransactionClient,
  which: Which,
  reason: string,
  now: Date,
): Promise<string[]> => {
  const events = await tx.event.updateManyAndReturn({
    where: { ...which, status: 'published', startsAt: { gt: now } },
    data: cancelled(reason, now),
    select: { id: true },
  });
  const ids = events.map(({ id }) => id);
  if (ids.length > 0) {
    await refundEventToppings(tx, ids, now);
    await endEventPromotions(tx, ids, now);
  }
  return ids;
};

/**
 * The upcoming events the superadmin hid, cancelled so that restoring them later can't publish
 * an event of a deleted account, a blocked organizer or an inactive group. Nobody is told (only
 * the superadmin sees them) and nothing is given back: they lost their audience when hidden.
 */
export const cancelHiddenEvents = async (
  tx: Prisma.TransactionClient,
  which: Which,
  reason: string,
  now: Date,
): Promise<string[]> => {
  const events = await tx.event.updateManyAndReturn({
    where: { ...which, status: 'hidden', startsAt: { gt: now } },
    data: cancelled(reason, now),
    select: { id: true },
  });
  return events.map(({ id }) => id);
};
