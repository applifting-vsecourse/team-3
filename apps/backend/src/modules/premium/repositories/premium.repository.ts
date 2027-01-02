import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import type { PlacementRow } from '@/modules/premium/domain/placement';
import {
  planOf,
  plusMonthsOf,
  plusValidUntilAfterPayment,
  pragueMonthOf,
  startOfPragueMonth,
  type PaymentType,
} from '@/modules/premium/domain/plan';
import {
  isPromotionRunning,
  promotionBalance,
  promotionEndsAt,
  promotionRefusal,
  type PromotableEvent,
  type PromotionRefusal,
} from '@/modules/premium/domain/promotion';
import {
  pickToppingSource,
  toppingBalance,
  toppingEndsAt,
  toppingRefusal,
  type ToppingEvent,
  type ToppingRefusal,
  type ToppingSource,
} from '@/modules/premium/domain/topping';
import { Injectable } from '@nestjs/common';

type Db = Prisma.TransactionClient;

export type ToppingCounts = {
  usedFromPlanThisMonth: number;
  /** Plan toppings of an earlier month given back this month (`toppingBalance`). */
  creditedFromPlanThisMonth: number;
  /** Starter ones used and not given back. */
  starterUsed: number;
  purchasedPaid: number;
  purchasedUsed: number;
};

export type PaymentRow = {
  id: string;
  userId: string;
  type: PaymentType;
  eventId: string | null;
  amount: number;
  status: 'pending' | 'confirmed' | 'rejected';
  createdAt: Date;
  confirmedAt: Date | null;
  /** The Stripe Checkout session opened for it; null: the simulated payment. */
  stripeSessionId: string | null;
};

const paymentSelect = {
  id: true,
  userId: true,
  type: true,
  eventId: true,
  amount: true,
  status: true,
  createdAt: true,
  confirmedAt: true,
  stripeSessionId: true,
} satisfies Prisma.PaymentSelect;

/** The overview's rows of each kind: years of use, and still one bounded read. */
const PLACEMENTS_LIMIT = 100;

const placementSelect = {
  id: true,
  startsAt: true,
  endsAt: true,
  refundedAt: true,
  event: {
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      visibility: true,
      organizerUserId: true,
      minParticipants: true,
      offAppCount: true,
      imageKey: true,
      activity: { select: { slug: true } },
      // who joined meanwhile and who waits; the rejected and the gone don't count
      participations: {
        where: { status: { in: ['approved', 'pending'] } },
        select: { userId: true, status: true, approvedAt: true },
      },
    },
  },
} satisfies Prisma.ToppingSelect;

/** What confirming did: confirmed now, had been confirmed before (a retry), or no such payment. */
export type ConfirmResult = 'confirmed' | 'already-confirmed' | 'not-found';

export type PromoteResult =
  | { ok: true; id: string; source: ToppingSource; endsAt: Date }
  | {
      ok: false;
      refusal:
        | PromotionRefusal
        | 'NO_PROMOTIONS'
        | 'NOT_FOUND'
        | 'CREDIT_SOURCE_CHANGED';
    };

/** The event as the promotion's rules need it (#104), with its running promotion's end. */
export type PromotionEvent = PromotableEvent & {
  /** Until when it is recommended; null when no promotion of it runs. */
  recommendedUntil: Date | null;
};

export type TopResult =
  | { ok: true; source: ToppingSource; endsAt: Date }
  | {
      ok: false;
      refusal:
        ToppingRefusal | 'NO_TOPPINGS' | 'NOT_FOUND' | 'CREDIT_SOURCE_CHANGED';
    };

/**
 * Plans, simulated payments and toppings (#354, #69). Every change of a user's balance runs in
 * one transaction under a per-user advisory lock, so two tabs can't spend one topping twice or
 * extend Plus by one payment twice; the event's row is locked too, so it can't be topped twice.
 */
@Injectable()
export class PremiumRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Until when the user's Plus is paid; null when it never was. */
  async plusValidUntil(
    userId: string,
    db: Db = this.prisma,
  ): Promise<Date | null> {
    const subscription = await db.subscription.findUnique({
      where: { userId },
      select: { validUntil: true },
    });
    return subscription?.validUntil ?? null;
  }

  /** The counts behind the balance (domain `toppingBalance`). */
  async toppingCounts(
    userId: string,
    now: Date,
    db: Db = this.prisma,
  ): Promise<ToppingCounts> {
    const month = pragueMonthOf(now);
    const [
      usedFromPlanThisMonth,
      purchasedPaid,
      purchasedUsed,
      creditedFromPlanThisMonth,
      starterUsed,
    ] = await Promise.all([
      db.topping.count({
        where: {
          userId,
          source: 'plan',
          period: month,
          refundedAt: null,
        },
      }),
      db.payment.count({
        where: { userId, type: 'promotion', status: 'confirmed' },
      }),
      db.topping.count({
        where: { userId, source: 'purchased', refundedAt: null },
      }),
      db.topping.count({
        where: {
          userId,
          source: 'plan',
          period: { not: month },
          refundedAt: { gte: startOfPragueMonth(now) },
        },
      }),
      db.topping.count({
        where: { userId, source: 'starter', refundedAt: null },
      }),
    ]);
    return {
      usedFromPlanThisMonth,
      creditedFromPlanThisMonth,
      starterUsed,
      purchasedPaid,
      purchasedUsed,
    };
  }

  /** How many members-only events the account founded without Plus (`claimMembersOnlyEvent`). */
  async starterMembersOnlyUsed(userId: string): Promise<number> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { starterMembersOnlyUsed: true },
    });
    return user?.starterMembersOnlyUsed ?? 0;
  }

  /** The event as the topping's rules need it; null when it doesn't exist. */
  async findToppingEvent(eventId: string): Promise<ToppingEvent | null> {
    return this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        organizerUserId: true,
        status: true,
        visibility: true,
        startsAt: true,
        promotedUntil: true,
      },
    });
  }

  /** The counts behind the promotions' balance (#104), as `toppingCounts` for the toppings. */
  async promotionCounts(
    userId: string,
    now: Date,
    db: Db = this.prisma,
  ): Promise<ToppingCounts> {
    const month = pragueMonthOf(now);
    const [
      usedFromPlanThisMonth,
      purchasedPaid,
      purchasedUsed,
      creditedFromPlanThisMonth,
      starterUsed,
    ] = await Promise.all([
      db.eventPromotion.count({
        where: { userId, source: 'plan', period: month, refundedAt: null },
      }),
      db.payment.count({
        where: { userId, type: 'event_promotion', status: 'confirmed' },
      }),
      db.eventPromotion.count({
        where: { userId, source: 'purchased', refundedAt: null },
      }),
      db.eventPromotion.count({
        where: {
          userId,
          source: 'plan',
          period: { not: month },
          refundedAt: { gte: startOfPragueMonth(now) },
        },
      }),
      db.eventPromotion.count({
        where: { userId, source: 'starter', refundedAt: null },
      }),
    ]);
    return {
      usedFromPlanThisMonth,
      creditedFromPlanThisMonth,
      starterUsed,
      purchasedPaid,
      purchasedUsed,
    };
  }

  /** The event as the promotion's rules need it; null when it doesn't exist. */
  async findPromotionEvent(
    eventId: string,
    now: Date,
  ): Promise<PromotionEvent | null> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        organizerUserId: true,
        status: true,
        visibility: true,
        startsAt: true,
        maxParticipants: true,
        offAppCount: true,
        _count: {
          select: { participations: { where: { status: 'approved' } } },
        },
        promotions: {
          where: {
            refundedAt: null,
            startsAt: { lte: now },
            endsAt: { gt: now },
          },
          select: { endsAt: true },
          orderBy: { endsAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!event) return null;
    const { promotions, _count, ...rest } = event;
    return {
      ...rest,
      approvedCount: _count.participations,
      recommendedUntil: promotions[0]?.endsAt ?? null,
    };
  }

  createPayment(data: {
    userId: string;
    type: PaymentType;
    amount: number;
    eventId: string | null;
  }): Promise<PaymentRow> {
    return this.prisma.payment.create({ data, select: paymentSelect });
  }

  /** The user's own payment; someone else's is as good as none. */
  findPayment(id: string, userId: string): Promise<PaymentRow | null> {
    return this.prisma.payment.findFirst({
      where: { id, userId },
      select: paymentSelect,
    });
  }

  /**
   * Give the most recent checkout a place on every visit. Rotate the rest so a few
   * abandoned checkouts cannot hide a payment made before the window was closed.
   */
  async findPaymentsAtStripe(
    userId: string,
    take: number,
  ): Promise<{ id: string }[]> {
    if (take < 1) return [];
    const where = {
      userId,
      status: 'pending' as const,
      stripeSessionId: { not: null },
    };
    const latest = await this.prisma.payment.findFirst({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    if (!latest) return [];
    if (take === 1) return [latest];
    const older = await this.prisma.payment.findMany({
      where: { ...where, id: { not: latest.id } },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: take - 1,
      select: { id: true },
    });
    return [latest, ...older];
  }

  /** Move checked sessions to the end of the queue, leaving concurrent confirmations alone. */
  async noteStripeChecks(
    userId: string,
    ids: string[],
    now: Date,
  ): Promise<void> {
    await this.prisma.payment.updateMany({
      where: {
        userId,
        id: { in: ids },
        status: 'pending',
        stripeSessionId: { not: null },
      },
      data: { updatedAt: now },
    });
  }

  /** Only Stripe can report that this specific session expired. Closing a tab is not enough. */
  async expireStripePayment(
    userId: string,
    id: string,
    stripeSessionId: string,
  ): Promise<void> {
    await this.prisma.payment.updateMany({
      where: { id, userId, status: 'pending', stripeSessionId },
      data: { status: 'rejected' },
    });
  }

  /**
   * Binds a pending payment to the Stripe Checkout session opened for it, once: from
   * then on only that session can pay it, and the simulated card can't. False when the payment
   * isn't pending or already has a session.
   */
  async attachStripeSession(
    id: string,
    userId: string,
    stripeSessionId: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.payment.updateMany({
      where: { id, userId, status: 'pending', stripeSessionId: null },
      data: { stripeSessionId },
    });
    return count === 1;
  }

  /**
   * Confirms a pending payment and gives what it bought, once: the status changes only from
   * pending, so a retry (a double click, a second tab, a lost answer) finds it confirmed and
   * changes nothing. A month (or a year) of Plus extends `validUntil`; a topping is counted
   * from the confirmed payments (`toppingCounts`), so it needs no write of its own.
   * `stripeSessionId` says how it was paid: null by the simulated card, else by that session
   * at Stripe. The row must agree, so a payment sent to Stripe is never confirmed by the
   * simulation and the other way round — there is one way to the credit, also under a race.
   */
  confirmPayment(
    id: string,
    userId: string,
    now: Date,
    stripeSessionId: string | null = null,
  ): Promise<ConfirmResult> {
    return this.prisma.$transaction(async (db) => {
      await this.lockUser(db, userId);
      const { count } = await db.payment.updateMany({
        where: { id, userId, status: 'pending', stripeSessionId },
        data: { status: 'confirmed', confirmedAt: now },
      });
      const payment = await db.payment.findFirst({
        where: { id, userId },
        select: { type: true, status: true },
      });
      if (!payment) return 'not-found';
      if (count === 0) {
        return payment.status === 'confirmed'
          ? 'already-confirmed'
          : 'not-found';
      }
      const months = plusMonthsOf(payment.type);
      if (months > 0) {
        const validUntil = plusValidUntilAfterPayment(
          await this.plusValidUntil(userId, db),
          now,
          months,
        );
        await db.subscription.upsert({
          where: { userId },
          create: { userId, validUntil },
          update: { validUntil },
        });
      }
      return 'confirmed';
    });
  }

  /**
   * Tops the event with one of the user's toppings: the event's row and the user's balance are
   * locked, checked and written in one transaction (which topping goes: `pickToppingSource`).
   */
  topEvent(
    eventId: string,
    userId: string,
    now: Date,
    isPremiumEnabled: boolean,
    expectedSource?: ToppingSource,
  ): Promise<TopResult> {
    return this.prisma.$transaction(async (db) => {
      await this.lockUser(db, userId);
      const rows = await db.$queryRaw<ToppingEvent[]>`
        SELECT "organizerUserId", "status"::text AS "status", "visibility"::text AS "visibility", "startsAt", "promotedUntil"
        FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = rows[0];
      if (!event) return { ok: false, refusal: 'NOT_FOUND' };
      const refusal = toppingRefusal(event, userId, now);
      if (refusal) return { ok: false, refusal };
      const plan = planOf(
        await this.plusValidUntil(userId, db),
        now,
        isPremiumEnabled,
      );
      const source = pickToppingSource(
        toppingBalance({
          plan,
          ...(await this.toppingCounts(userId, now, db)),
        }),
      );
      if (!source) return { ok: false, refusal: 'NO_TOPPINGS' };
      if (expectedSource !== undefined && expectedSource !== source) {
        return { ok: false, refusal: 'CREDIT_SOURCE_CHANGED' };
      }
      const endsAt = toppingEndsAt(now, event.startsAt);
      await db.topping.create({
        data: {
          userId,
          eventId,
          source,
          period: source === 'plan' ? pragueMonthOf(now) : null,
          startsAt: now,
          endsAt,
        },
      });
      await db.event.update({
        where: { id: eventId },
        data: { promotedUntil: endsAt },
      });
      return { ok: true, source, endsAt };
    });
  }

  /**
   * Promotes the event with one of the user's promotions (#104), as `topEvent` tops it: the
   * user's balance and the event's row are locked, checked and written in one transaction, so
   * two tabs neither spend one promotion twice nor promote the event twice. The audience hears
   * of it from the scheduler (`notifiedAt` stays null here), never in this request.
   */
  promoteEvent(
    eventId: string,
    userId: string,
    now: Date,
    isPremiumEnabled: boolean,
    expectedSource?: ToppingSource,
  ): Promise<PromoteResult> {
    return this.prisma.$transaction(async (db) => {
      await this.lockUser(db, userId);
      const rows = await db.$queryRaw<Omit<PromotableEvent, 'approvedCount'>[]>`
        SELECT "organizerUserId", "status"::text AS "status", "visibility"::text AS "visibility", "startsAt", "maxParticipants", "offAppCount"
        FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = rows[0];
      if (!event) return { ok: false, refusal: 'NOT_FOUND' };
      // under the event's lock, like every write that takes a place
      const approvedCount = await db.participation.count({
        where: { eventId, status: 'approved' },
      });
      const running = await db.eventPromotion.findMany({
        where: { eventId, refundedAt: null, endsAt: { gt: now } },
        select: { startsAt: true, endsAt: true, refundedAt: true },
      });
      const refusal = promotionRefusal(
        { ...event, approvedCount },
        running.some((promotion) => isPromotionRunning(promotion, now)),
        userId,
        now,
      );
      if (refusal) return { ok: false, refusal };
      const plan = planOf(
        await this.plusValidUntil(userId, db),
        now,
        isPremiumEnabled,
      );
      const source = pickToppingSource(
        promotionBalance({
          plan,
          ...(await this.promotionCounts(userId, now, db)),
        }),
      );
      if (!source) return { ok: false, refusal: 'NO_PROMOTIONS' };
      if (expectedSource !== undefined && expectedSource !== source) {
        return { ok: false, refusal: 'CREDIT_SOURCE_CHANGED' };
      }
      const endsAt = promotionEndsAt(now, event.startsAt);
      const { id } = await db.eventPromotion.create({
        data: {
          userId,
          eventId,
          source,
          period: source === 'plan' ? pragueMonthOf(now) : null,
          startsAt: now,
          endsAt,
        },
        select: { id: true },
      });
      return { ok: true, id, source, endsAt };
    });
  }

  /** One user's premium changes at a time, until the transaction ends. */
  private async lockUser(db: Db, userId: string): Promise<void> {
    await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`premium:${userId}`}))`;
  }

  /**
   * The user's used toppings and promotions, the newest of each, with what the overview says of
   * their event (its picture, who joined, who waits), and whether they organize any event. Without the events a superadmin deactivated: their detail is 404 for the organizer.
   */
  async findPlacements(userId: string): Promise<{
    hasOwnEvent: boolean;
    toppings: PlacementRow[];
    promotions: PlacementRow[];
  }> {
    const visible = {
      status: { in: ['published', 'cancelled'] },
    } satisfies Prisma.EventWhereInput;
    const query = {
      where: { userId, event: visible },
      select: placementSelect,
      orderBy: { startsAt: 'desc' as const },
      take: PLACEMENTS_LIMIT,
    };
    const [ownEvent, toppings, promotions] = await Promise.all([
      this.prisma.event.findFirst({
        where: { organizerUserId: userId, ...visible },
        select: { id: true },
      }),
      this.prisma.topping.findMany(query),
      this.prisma.eventPromotion.findMany(query),
    ]);
    return { hasOwnEvent: ownEvent !== null, toppings, promotions };
  }
}
