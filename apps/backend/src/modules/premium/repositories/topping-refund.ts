import type { Prisma } from '@/generated/prisma/client';

/**
 * Cancelling an event gives its running topping back (#69, PO 29. 11. proposal): the row is
 * marked refunded, so it no longer counts against the month's 3 or the bought ones. A plan
 * topping of a month of Plus that is already over is added to the
 * month of the refund instead (`PremiumRepository.toppingCounts`). One that already ran its
 * course was used. Runs on the caller's transaction, so it is a function, not a provider;
 * `cancelPublishedEvents` is the one that calls it.
 */
export const refundEventToppings = (
  tx: Prisma.TransactionClient,
  eventIds: string[],
  now: Date,
): Promise<Prisma.BatchPayload> =>
  tx.topping.updateMany({
    where: {
      eventId: { in: eventIds },
      refundedAt: null,
      endsAt: { gt: now },
    },
    data: { refundedAt: now },
  });

/**
 * Cancelling an event ends its promotion. It goes back to the balance (marked refunded, like a
 * topping) only while nobody got its upozornění: that goes out right after promoting, to up to
 * 200 people, so promoting, cancelling and founding the event again would reach them for free
 * over and over. One that reached somebody just ends now.
 *
 * The scheduler writes the count under the promotion's row lock, so the first statement waits
 * for it and then sees it.
 */
export const endEventPromotions = async (
  tx: Prisma.TransactionClient,
  eventIds: string[],
  now: Date,
): Promise<void> => {
  const running = {
    eventId: { in: eventIds },
    refundedAt: null,
    endsAt: { gt: now },
  } satisfies Prisma.EventPromotionWhereInput;
  await tx.eventPromotion.updateMany({
    where: { ...running, notifiedCount: 0 },
    data: { refundedAt: now },
  });
  await tx.eventPromotion.updateMany({
    where: running,
    data: { endsAt: now },
  });
};
