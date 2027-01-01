import type { Prisma } from '@/generated/prisma/client';
import { planOf } from '@/modules/premium/domain/plan';
import { STARTER_MEMBERS_ONLY_EVENTS } from '@/modules/premium/domain/starter';

/**
 * Whether the user may found one more members-only event, and if it is one of the starter ones,
 * counts it: false when they are used up or requirePlus forbids using one. With Plus nothing is counted, so
 * after it ends as many are left as before.
 *
 * Runs on the transaction that writes the event, so it is a function, not a provider. The check
 * and the count are one conditional update: a second tab waits for the row and then sees the
 * new count. The count stays on the account, not on the event, because an event changes its
 * organizer when the group is handed over, and a cancelled one must not give the place back.
 */
export const claimMembersOnlyEvent = async (
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
  requirePlus = false,
): Promise<boolean> => {
  const subscription = await tx.subscription.findUnique({
    where: { userId },
    select: { validUntil: true },
  });
  if (planOf(subscription?.validUntil ?? null, now, true) === 'plus') {
    return true;
  }
  // A paused group can start on members-only under Plus. Its free events never refill.
  if (requirePlus) return false;
  const { count } = await tx.user.updateMany({
    where: {
      id: userId,
      starterMembersOnlyUsed: { lt: STARTER_MEMBERS_ONLY_EVENTS },
    },
    data: { starterMembersOnlyUsed: { increment: 1 } },
  });
  return count === 1;
};
