import type { Prisma } from '@/generated/prisma/client';

/**
 * Cancelling an event gives its running topping back (#69, PO 29. 11. proposal): the row is
 * marked refunded, so it no longer counts against the month's 3 or the bought ones. A plan
 * topping of a month that is already over (used 30. 11., cancelled 1. 12.) is added to the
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
 * Cancelling an event ends its promotion (#104) and gives a running one back like a topping:
 * the row is marked refunded, so it no longer counts against the month's one or the bought
 * ones, the home page stops recommending the event and the e-mails not sent yet don't go.
 */
export const refundEventPromotions = (
  tx: Prisma.TransactionClient,
  eventIds: string[],
  now: Date,
): Promise<Prisma.BatchPayload> =>
  tx.eventPromotion.updateMany({
    where: {
      eventId: { in: eventIds },
      refundedAt: null,
      endsAt: { gt: now },
    },
    data: { refundedAt: now },
  });
