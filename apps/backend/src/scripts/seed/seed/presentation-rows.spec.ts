import { PrismaService } from '@/core/prisma/prisma.service';
import {
  MESSAGE_BODY_MAX_LENGTH,
  MESSAGE_SUBJECT_MAX_LENGTH,
} from '@/modules/event/domain/event-message';
import { isPromotedAt } from '@/modules/event/domain/promoted';
import { planOf } from '@/modules/premium/domain/plan';
import {
  isPromotionRunning,
  promotionBalance,
} from '@/modules/premium/domain/promotion';
import { toppingBalance } from '@/modules/premium/domain/topping';
import { isWithinRatingWindow } from '@/modules/rating/domain/rating-window';
import { mockDeep } from 'jest-mock-extended';
import { buildContentRows, type ContentRows } from './content-rows';
import {
  deletePresentationRows,
  insertPresentationRows,
  SEED_ID_PREFIX,
} from './presentation-rows';

const build = (now: Date): ContentRows => {
  let next = 0;
  return buildContentRows({
    now,
    userId: (key) => `u-${key}`,
    activityId: (slug) => `a-${slug}`,
    localityId: (slug) => `l-${slug}`,
    newId: () => `id-${next++}`,
  });
};
const PETRA = 'u-organizator';
// the turn of a month too: what the plan gave last month doesn't count this month
const MOMENTS = [
  '2027-01-01T00:30',
  '2027-01-03T12:00',
  '2027-01-29T20:00',
].map((at) => new Date(`${at}:00+01:00`));

describe('buildPresentationRows', () => {
  it.each(MOMENTS)('gives Petra alone Plus that lasts, seeded %s', (now) => {
    const { subscriptions } = build(now).presentation;

    expect(subscriptions.map((s) => s.userId)).toEqual([PETRA]);
    const inAWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    expect(planOf(subscriptions[0].validUntil as Date, inAWeek, true)).toBe(
      'plus',
    );
  });

  it.each(MOMENTS)(
    'tops one event and promotes another, both running, with some left to use, seeded %s',
    (now) => {
      const { events, presentation } = build(now);
      const { toppings, promotions, payments } = presentation;
      const counts = (
        rows: { source: string; period?: string | null }[],
        type: string,
      ) => ({
        plan: 'plus' as const,
        usedFromPlanThisMonth: rows.filter(
          (r) =>
            r.period === (now.getUTCMonth() === 11 ? '2026-12' : '2027-01'),
        ).length,
        creditedFromPlanThisMonth: 0,
        purchasedPaid: payments.filter((p) => p.type === type).length,
        purchasedUsed: rows.filter((r) => r.source === 'purchased').length,
      });

      const topped = events.filter((e) =>
        isPromotedAt(
          {
            promotedUntil: (e.promotedUntil as Date | undefined) ?? null,
            startsAt: e.startsAt as Date,
            status: e.status!,
          },
          now,
        ),
      );
      expect(topped.map((e) => e.organizerUserId)).toEqual([PETRA]);
      const running = promotions.filter((p) =>
        isPromotionRunning(
          {
            startsAt: p.startsAt as Date,
            endsAt: p.endsAt as Date,
            refundedAt: null,
          },
          now,
        ),
      );
      expect(running).toHaveLength(1);
      expect(
        toppingBalance(counts(toppings, 'promotion')).total,
      ).toBeGreaterThan(0);
      expect(
        promotionBalance(counts(promotions, 'event_promotion')).total,
      ).toBeGreaterThan(0);
    },
  );

  it("writes the organizer's messages after the event was created, as the API would take them", () => {
    const { events, presentation } = build(MOMENTS[0]);

    expect(presentation.messages.length).toBeGreaterThan(0);
    for (const message of presentation.messages) {
      const event = events.find((e) => e.id === message.eventId)!;
      expect(message.senderId).toBe(event.organizerUserId);
      expect((message.createdAt as Date).getTime()).toBeGreaterThan(
        (event.createdAt as Date).getTime(),
      );
      expect(message.subject.length).toBeLessThanOrEqual(
        MESSAGE_SUBJECT_MAX_LENGTH,
      );
      expect(message.body.length).toBeLessThanOrEqual(MESSAGE_BODY_MAX_LENGTH);
    }
  });

  it('leaves Petra an event with several people to rate for five more days', () => {
    const now = MOMENTS[1];
    const { events, participations, participantRatings } = build(now);
    const inFiveDays = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);

    const toRate = events
      .filter(
        (e) =>
          e.organizerUserId === PETRA &&
          e.status === 'published' &&
          (e.endsAt as Date) < now &&
          isWithinRatingWindow(
            { startsAt: e.startsAt as Date, endsAt: e.endsAt as Date },
            inFiveDays,
          ),
      )
      .map(
        ({ id }) =>
          participations.filter((p) => p.eventId === id).length -
          participantRatings.filter((r) => r.eventId === id).length,
      );
    expect(Math.max(...toRate)).toBeGreaterThanOrEqual(5);
  });

  it('never lets the scheduler announce a seeded promotion to real people', () => {
    for (const promotion of build(MOMENTS[1]).presentation.promotions) {
      expect(promotion.notifiedAt).toBeTruthy();
      expect(promotion.emailedAt).toBeTruthy();
    }
  });

  it('points every row at the same build, with ids the next version finds', () => {
    const { events, groups, ratings, presentation } = build(MOMENTS[1]);
    const ids = new Set(
      [...events, ...groups, ...ratings].map((row) => row.id),
    );

    for (const row of [
      ...presentation.savedEvents,
      ...presentation.waitlist,
      ...presentation.toppings,
      ...presentation.promotions,
    ]) {
      expect(ids.has(row.eventId)).toBe(true);
    }
    for (const report of presentation.reports) {
      expect(ids.has(report.targetId) || report.targetId.startsWith('u-')).toBe(
        true,
      );
    }
    const kept = [
      ...presentation.payments,
      ...presentation.reports,
      ...presentation.moderationActions,
    ].map((row) => row.id!);
    expect(new Set(kept).size).toBe(kept.length);
    expect(kept.every((id) => id.startsWith(SEED_ID_PREFIX))).toBe(true);
  });
});

describe('insertPresentationRows', () => {
  it('signs the closed reports and the history with the superadmin', async () => {
    const tx = mockDeep<PrismaService>();
    tx.user.findFirst.mockResolvedValue({ id: 'admin' } as never);
    const { presentation } = build(MOMENTS[1]);

    await insertPresentationRows(tx, presentation);

    const [{ data: reports }] = tx.report.createMany.mock
      .calls[0] as unknown as [
      { data: { status: string; resolvedById: string | null }[] },
    ];
    for (const report of reports) {
      expect(report.resolvedById).toBe(
        report.status === 'open' ? null : 'admin',
      );
    }
    expect(tx.moderationAction.createMany).toHaveBeenCalledWith({
      data: presentation.moderationActions.map((action) => ({
        ...action,
        adminId: 'admin',
      })),
    });
  });

  it('leaves the history out without a superadmin, who the rows need', async () => {
    const tx = mockDeep<PrismaService>();
    tx.user.findFirst.mockResolvedValue(null);

    await insertPresentationRows(tx, build(MOMENTS[1]).presentation);

    expect(tx.report.createMany).toHaveBeenCalled();
    expect(tx.moderationAction.createMany).not.toHaveBeenCalled();
  });
});

describe('deletePresentationRows', () => {
  it('removes only the seed’s payments, reports and history, and the two accounts’ Plus', async () => {
    const tx = mockDeep<PrismaService>();

    await deletePresentationRows(tx, ['petra', 'tomas']);

    for (const table of [tx.payment, tx.report, tx.moderationAction]) {
      expect(table.deleteMany).toHaveBeenCalledWith({
        where: { id: { startsWith: SEED_ID_PREFIX } },
      });
    }
    expect(tx.subscription.deleteMany).toHaveBeenCalledWith({
      where: { userId: { in: ['petra', 'tomas'] } },
    });
  });
});
