import { Prisma } from '@/generated/prisma/client';
import {
  PAYMENT_TYPE_OF,
  plusValidUntilAfterPayment,
  pragueMonthOf,
  PRICES,
  type Product,
} from '@/modules/premium/domain/plan';
import { promotionEndsAt } from '@/modules/premium/domain/promotion';
import { toppingEndsAt } from '@/modules/premium/domain/topping';
import {
  PLUS_ACCOUNT,
  PLUS_PAID_HOURS_AGO,
  presentationBoosts,
  presentationMessages,
  presentationReports,
  presentationSavedEvents,
  presentationWaitlist,
  type SeedReport,
} from '@/scripts/seed/data/presentation-data';

/**
 * The ids of the rows that go away with no event or group: payments, reports and
 * interventions. The next version finds them by this prefix (`deletePresentationRows`), the
 * app's own ids are cuids and never start with it.
 */
export const SEED_ID_PREFIX = 'seed-';

const HOUR_IN_MS = 60 * 60 * 1000;

export type PresentationRows = {
  savedEvents: Prisma.SavedEventCreateManyInput[];
  messages: Prisma.EventMessageCreateManyInput[];
  waitlist: Prisma.EventWaitlistCreateManyInput[];
  subscriptions: Prisma.SubscriptionCreateManyInput[];
  payments: Prisma.PaymentCreateManyInput[];
  toppings: Prisma.ToppingCreateManyInput[];
  promotions: Prisma.EventPromotionCreateManyInput[];
  reports: Prisma.ReportCreateManyInput[];
  /** Without who did it: the superadmin's id is known only to the database. */
  moderationActions: Omit<Prisma.ModerationActionCreateManyInput, 'adminId'>[];
};

/** What the presentation's data point at, by their keys. */
export type PresentationRefs = {
  now: Date;
  userId: (key: string) => string;
  groupId: (key: string) => string;
  event: (key: string) => {
    id: string;
    startsAt: Date;
    organizerId: string;
  };
  rating: (
    eventKey: string,
    userKey: string,
  ) => {
    id: string;
    eventStars: number;
    organizerStars: number;
    comment: string | null;
  };
};

export function buildPresentationRows(
  refs: PresentationRefs,
): PresentationRows {
  return {
    ...buildLists(refs),
    ...buildPremium(refs),
    ...buildReports(refs),
  };
}

const hoursBefore = (date: Date, hours: number): Date =>
  new Date(date.getTime() - hours * HOUR_IN_MS);

const buildLists = ({
  now,
  userId,
  event,
}: PresentationRefs): Pick<
  PresentationRows,
  'savedEvents' | 'messages' | 'waitlist'
> => ({
  messages: presentationMessages.map(({ eventKey, hoursAgo, ...message }) => {
    const { id: eventId, organizerId: senderId } = event(eventKey);
    return {
      ...message,
      eventId,
      senderId,
      createdAt: hoursBefore(now, hoursAgo),
    };
  }),
  savedEvents: presentationSavedEvents.map((saved, index) => ({
    userId: userId(saved.userKey),
    eventId: event(saved.eventKey).id,
    createdAt: hoursBefore(now, index + 1),
  })),
  waitlist: presentationWaitlist.flatMap(({ eventKey, userKeys }) =>
    userKeys.map((userKey, index) => ({
      eventId: event(eventKey).id,
      userId: userId(userKey),
      // the first in the list waits the longest
      createdAt: hoursBefore(now, userKeys.length - index),
    })),
  ),
});

const buildPremium = ({
  now,
  userId,
  event,
}: PresentationRefs): Pick<
  PresentationRows,
  'subscriptions' | 'payments' | 'toppings' | 'promotions'
> => {
  const payer = userId(PLUS_ACCOUNT);
  const payments: PresentationRows['payments'] = [];
  const pay = (product: Product, at: Date, eventId: string | null): void => {
    payments.push({
      id: `${SEED_ID_PREFIX}payment-${payments.length + 1}`,
      userId: payer,
      type: PAYMENT_TYPE_OF[product],
      eventId,
      amount: PRICES[product],
      status: 'confirmed',
      confirmedAt: at,
      createdAt: at,
    });
  };

  const plusPaidAt = hoursBefore(now, PLUS_PAID_HOURS_AGO);
  pay('plus', plusPaidAt, null);

  const toppings: PresentationRows['toppings'] = [];
  const promotions: PresentationRows['promotions'] = [];
  for (const boost of presentationBoosts) {
    const { id: eventId, startsAt: eventStartsAt } = event(boost.eventKey);
    const startsAt = hoursBefore(
      boost.from === 'seed' ? now : eventStartsAt,
      boost.hoursBefore,
    );
    if (boost.source === 'purchased') pay(boost.kind, startsAt, eventId);
    const row = {
      userId: payer,
      eventId,
      source: boost.source,
      period: boost.source === 'plan' ? pragueMonthOf(startsAt) : null,
      startsAt,
      createdAt: startsAt,
    };
    if (boost.kind === 'topping') {
      toppings.push({ ...row, endsAt: toppingEndsAt(startsAt, eventStartsAt) });
    } else {
      promotions.push({
        ...row,
        endsAt: promotionEndsAt(startsAt, eventStartsAt),
        // already announced: else the scheduler would tell real testers in the
        // neighbourhood, some by e-mail, after every new version of the data
        notifiedAt: startsAt,
        emailedAt: startsAt,
      });
    }
  }
  return {
    subscriptions: [
      {
        userId: payer,
        validUntil: plusValidUntilAfterPayment(null, plusPaidAt),
        createdAt: plusPaidAt,
      },
    ],
    payments,
    toppings,
    promotions,
  };
};

const buildReports = (
  refs: PresentationRefs,
): Pick<PresentationRows, 'reports' | 'moderationActions'> => {
  const { now, userId } = refs;
  const reports: PresentationRows['reports'] = [];
  const moderationActions: PresentationRows['moderationActions'] = [];
  for (const report of presentationReports) {
    const { targetId, targetSnapshot } = reportTarget(report.target, refs);
    const { closed } = report;
    const closedAt = closed ? hoursBefore(now, closed.hoursAgo) : null;
    for (const reporter of report.reporters) {
      reports.push({
        id: `${SEED_ID_PREFIX}report-${reports.length + 1}`,
        targetType: report.target.type,
        targetId,
        targetSnapshot,
        reason: report.reason,
        comment: reporter.comment ?? null,
        reporterId: userId(reporter.userKey),
        status: !closed
          ? 'open'
          : closed.outcome === 'dismissed'
            ? 'rejected'
            : 'resolved',
        resolvedAt: closedAt,
        resolutionNote: closed?.note ?? null,
        createdAt: hoursBefore(now, reporter.hoursAgo),
      });
    }
    if (closed && closedAt) {
      moderationActions.push({
        id: `${SEED_ID_PREFIX}action-${moderationActions.length + 1}`,
        type:
          closed.outcome === 'dismissed' ? 'dismiss_reports' : 'delete_rating',
        targetType: report.target.type,
        targetId,
        reason: closed.note,
        reportCount: report.reporters.length,
        createdAt: closedAt,
      });
    }
  }
  return { reports, moderationActions };
};

const reportTarget = (
  target: SeedReport['target'],
  refs: PresentationRefs,
): { targetId: string; targetSnapshot?: Prisma.InputJsonValue } => {
  switch (target.type) {
    case 'event':
      return { targetId: refs.event(target.key).id };
    case 'group':
      return { targetId: refs.groupId(target.key) };
    case 'user':
      return { targetId: refs.userId(target.key) };
    case 'rating': {
      const rating = refs.rating(target.eventKey, target.userKey);
      return {
        targetId: rating.id,
        targetSnapshot: {
          stars: rating.eventStars,
          organizerStars: rating.organizerStars,
          comment: rating.comment,
        },
      };
    }
  }
};

/**
 * Puts Plus of the two accounts back to what the data say, also when a tester bought it for the
 * one on Free meanwhile, and removes what the previous version inserted. Toppings, promotions,
 * saved events and the waitlist go with their events.
 */
export async function deletePresentationRows(
  tx: Prisma.TransactionClient,
  planAccountIds: string[],
): Promise<void> {
  const seeded = { where: { id: { startsWith: SEED_ID_PREFIX } } };
  await tx.moderationAction.deleteMany(seeded);
  await tx.report.deleteMany(seeded);
  await tx.payment.deleteMany(seeded);
  await tx.subscription.deleteMany({
    where: { userId: { in: planAccountIds } },
  });
}

/** After the events and ratings: the rows point at them. */
export async function insertPresentationRows(
  tx: Prisma.TransactionClient,
  rows: PresentationRows,
): Promise<void> {
  await tx.savedEvent.createMany({ data: rows.savedEvents });
  await tx.eventMessage.createMany({ data: rows.messages });
  await tx.eventWaitlist.createMany({ data: rows.waitlist });
  await tx.subscription.createMany({ data: rows.subscriptions });
  await tx.payment.createMany({ data: rows.payments });
  await tx.topping.createMany({ data: rows.toppings });
  await tx.eventPromotion.createMany({ data: rows.promotions });

  const admin = await tx.user.findFirst({
    where: { role: 'admin', deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  await tx.report.createMany({
    data: rows.reports.map((report) => ({
      ...report,
      resolvedById: report.status === 'open' ? null : (admin?.id ?? null),
    })),
  });
  // the history needs who did it: without a superadmin there is none to show it to either
  if (admin) {
    await tx.moderationAction.createMany({
      data: rows.moderationActions.map((action) => ({
        ...action,
        adminId: admin.id,
      })),
    });
  }
}
