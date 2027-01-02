import type { Prisma } from '@/generated/prisma/client';
import { isFull, waitlistToldBefore } from '@/modules/event/domain/waitlist';

/**
 * Clears the waitlist's `notifiedAt` once the event is full again (PO-08,
 * review #550), in the transaction that took the last place or lowered the
 * maximum: the place they were told of is gone, so the next freed one is
 * news to all of them again. While the announced place stays free nothing
 * changes, so places freed one by one tell each of them once. Only when the place
 * went back to someone who left it in the last 12 hours (`isTakenBack`, QA-A023) do
 * those told in those hours stay marked: leaving and joining back over and over
 * doesn't send the waitlist the same news again. A place taken by anyone else
 * rearms everyone, so the next freed one is news again (review #696, QA-A205).
 */
export async function rearmWaitlistWhenFull(
  tx: Prisma.TransactionClient,
  eventId: string,
  now: Date = new Date(),
  isTakenBack = false,
): Promise<void> {
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: { maxParticipants: true, offAppCount: true },
  });
  if (!event) return;
  const approvedCount = await tx.participation.count({
    where: { eventId, status: 'approved' },
  });
  // the people off the app (#556) take places like the approved
  if (
    !isFull(
      { approvedCount, offAppCount: event.offAppCount },
      event.maxParticipants,
    )
  ) {
    return;
  }
  await tx.eventWaitlist.updateMany({
    where: isTakenBack
      ? { eventId, notifiedAt: { lt: waitlistToldBefore(now) } }
      : { eventId, notifiedAt: { not: null } },
    data: { notifiedAt: null },
  });
}
