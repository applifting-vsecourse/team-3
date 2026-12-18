import type { Prisma } from '@/generated/prisma/client';

/**
 * One cancelled event, or several at once (a deactivated group). The caller passes only the
 * events that were published: a hidden or draft one was never offered to anyone, so cancelling
 * it doesn't give anything back, whoever cancels it.
 */
type EventIds = string | readonly string[];

const eventIdFilter = (eventIds: EventIds): string | { in: string[] } =>
  typeof eventIds === 'string' ? eventIds : { in: [...eventIds] };

/**
 * Cancelling an event gives its running topping back (#69, PO 29. 11. proposal): the row is
 * marked refunded, so it no longer counts against the month's 3 or the bought ones. A plan
 * topping of a month that is already over (used 30. 11., cancelled 1. 12.) is added to the
 * month of the refund instead (`PremiumRepository.toppingCounts`). One that already ran its
 * course was used. Runs on the caller's transaction (`EventRepository`
 * cancels and refunds at once), so it is a function, not a provider.
 */
export const refundEventToppings = (
  tx: Prisma.TransactionClient,
  eventIds: EventIds,
  now: Date,
): Promise<Prisma.BatchPayload> =>
  tx.topping.updateMany({
    where: {
      eventId: eventIdFilter(eventIds),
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
  eventIds: EventIds,
  now: Date,
): Promise<Prisma.BatchPayload> =>
  tx.eventPromotion.updateMany({
    where: {
      eventId: eventIdFilter(eventIds),
      refundedAt: null,
      endsAt: { gt: now },
    },
    data: { refundedAt: now },
  });
