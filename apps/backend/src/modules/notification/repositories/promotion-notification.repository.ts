import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import { composePromotionInApp } from '@/modules/notification/domain/in-app';
import {
  claimLog,
  markLogSent,
  MAX_SCHEDULED_EMAIL_ATTEMPTS,
  releaseLog,
} from '@/modules/notification/repositories/notification-log';
import {
  pickPromotionAudience,
  PROMOTION_EMAIL_INTERVAL_DAYS,
  promotionAudienceWhere,
} from '@/modules/premium/domain/promotion';
import { Injectable } from '@nestjs/common';

/** One send log row per promotion and person (#104); exported and deleted with the account. */
export const promotionEmailKey = (
  promotionId: string,
  userId: string,
): string => `event-promoted:${promotionId}:${userId}`;

export const PROMOTION_EMAIL_TYPE = 'event-promoted';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A promotion the scheduler still has work with: running (not given back, not over, the event
 * published and ahead) and its audience not told yet, or its e-mails not finished.
 */
export const duePromotionsWhere = (
  now: Date,
): Prisma.EventPromotionWhereInput => ({
  refundedAt: null,
  startsAt: { lte: now },
  endsAt: { gt: now },
  event: { status: 'published', visibility: 'public', startsAt: { gt: now } },
  OR: [{ notifiedAt: null }, { emailedAt: null }],
});

export type DuePromotion = {
  id: string;
  eventId: string;
  notifiedAt: Date | null;
};

export type PromotionEmailRecipient = {
  id: string;
  email: string;
  emailRecommendations: boolean;
};

/** `limited`: the weekly limit (or the switch) says no; `busy`: claimed elsewhere or settled. */
export type EmailClaim =
  | { kind: 'claimed'; claimToken: string }
  | { kind: 'limited' }
  | { kind: 'busy' };

export type PromotedEventView = {
  id: string;
  title: string;
  startsAt: Date;
  address: string;
  activityName: string;
};

/** What the scheduler of promotions (#104) reads and writes. */
@Injectable()
export class PromotionNotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDue(now: Date): Promise<DuePromotion[]> {
    return this.prisma.eventPromotion.findMany({
      where: duePromotionsWhere(now),
      select: { id: true, eventId: true, notifiedAt: true },
      orderBy: { startsAt: 'asc' },
    });
  }

  /** Still due after a claim: the event may have been cancelled meanwhile. */
  async isDue(promotionId: string, now: Date): Promise<boolean> {
    const count = await this.prisma.eventPromotion.count({
      where: { ...duePromotionsWhere(now), id: promotionId },
    });
    return count > 0;
  }

  findEvent(eventId: string): Promise<PromotedEventView | null> {
    return this.prisma.event
      .findUnique({
        where: { id: eventId },
        select: {
          id: true,
          title: true,
          startsAt: true,
          address: true,
          activity: { select: { name: true } },
        },
      })
      .then((event) =>
        event
          ? {
              id: event.id,
              title: event.title,
              startsAt: event.startsAt,
              address: event.address,
              activityName: event.activity.name,
            }
          : null,
      );
  }

  /**
   * Tells the audience once: under the promotion's row lock, only while nobody told it yet,
   * finds the people it fits (`promotionAudienceWhere`, then the exact okolí and the cap,
   * nearest first), writes their upozornění and marks it told — all in one transaction, so two
   * schedulers (or a restart in the middle) never write it twice nor lose it. Returns how many
   * were told; null when it was told already or isn't due any more.
   */
  notifyAudience(promotionId: string, now: Date): Promise<number | null> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ notifiedAt: Date | null }[]>`
        SELECT "notifiedAt" FROM "event_promotion" WHERE "id" = ${promotionId} FOR UPDATE`;
      if (!rows[0] || rows[0].notifiedAt !== null) return null;
      const promotion = await tx.eventPromotion.findFirst({
        where: { ...duePromotionsWhere(now), id: promotionId },
        select: {
          event: {
            select: {
              id: true,
              title: true,
              startsAt: true,
              activityId: true,
              organizerUserId: true,
              lat: true,
              lng: true,
            },
          },
        },
      });
      if (!promotion) return null;
      const { event } = promotion;
      const candidates = await tx.user.findMany({
        where: promotionAudienceWhere(event),
        select: {
          id: true,
          homeLocality: { select: { lat: true, lng: true } },
        },
      });
      const audience = pickPromotionAudience(
        candidates.flatMap(({ id, homeLocality }) =>
          homeLocality ? [{ id, home: homeLocality }] : [],
        ),
        event,
      );
      const message = composePromotionInApp(event);
      if (audience.length > 0) {
        await tx.notification.createMany({
          // one moment for all of them: the e-mails find the same people by it
          data: audience.map(({ id }) => ({
            userId: id,
            ...message,
            createdAt: now,
          })),
        });
      }
      await tx.eventPromotion.update({
        where: { id: promotionId },
        // nobody in the okolí counts as nobody told: cancelling then gives it back
        data: { notifiedAt: now, notifiedCount: audience.length },
      });
      return audience.length;
    });
  }

  /**
   * Who got the promotion's upozornění, as the e-mail needs them: not deleted, blocked or
   * unverified meanwhile.
   */
  async findEmailRecipients(
    eventId: string,
    notifiedAt: Date,
  ): Promise<PromotionEmailRecipient[]> {
    const rows = await this.prisma.notification.findMany({
      where: {
        type: 'event_promoted',
        targetType: 'event',
        targetId: eventId,
        createdAt: notifiedAt,
        // who joined or queued since the upozornění gets no e-mail asking them to
        user: {
          participations: { none: { eventId } },
          waitlists: { none: { eventId } },
        },
      },
      select: {
        user: {
          select: {
            id: true,
            email: true,
            emailVerified: true,
            emailRecommendations: true,
            deletedAt: true,
            blockedAt: true,
          },
        },
      },
      orderBy: { userId: 'asc' },
    });
    return rows.flatMap(({ user }) =>
      user.emailVerified && user.deletedAt === null && user.blockedAt === null
        ? [
            {
              id: user.id,
              email: user.email,
              emailRecommendations: user.emailRecommendations,
            },
          ]
        : [],
    );
  }

  /**
   * When the last promotion e-mail went to the user, or one is being sent right now (then
   * `now`): the weekly limit's input. Read under the user's lock in `claimEmail`.
   */
  async lastPromotionEmailAt(
    userId: string,
    exceptKey: string,
    now: Date,
    db: Pick<Prisma.TransactionClient, 'notificationLog'> = this.prisma,
  ): Promise<Date | null> {
    const since = new Date(
      now.getTime() - PROMOTION_EMAIL_INTERVAL_DAYS * DAY_MS,
    );
    const [sent, inFlight] = await Promise.all([
      db.notificationLog.findFirst({
        where: {
          userId,
          type: PROMOTION_EMAIL_TYPE,
          sentAt: { gte: since },
          key: { not: exceptKey },
        },
        select: { sentAt: true },
        orderBy: { sentAt: 'desc' },
      }),
      db.notificationLog.count({
        where: {
          userId,
          type: PROMOTION_EMAIL_TYPE,
          sentAt: null,
          lockedUntil: { gt: now },
          key: { not: exceptKey },
        },
      }),
    ]);
    if (inFlight > 0) return now;
    return sent?.sentAt ?? null;
  }

  /**
   * Claims the e-mail of this promotion to this user, under a per-user lock, only when
   * `allowed` says the weekly limit lets it go: two promotions handled at once (two
   * instances) can't both send to one person within the week.
   */
  claimEmail(
    entry: { promotionId: string; eventId: string; userId: string },
    now: Date,
    allowed: (lastPromotionEmailAt: Date | null) => boolean,
  ): Promise<EmailClaim> {
    const key = promotionEmailKey(entry.promotionId, entry.userId);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`promotion-email:${entry.userId}`}))`;
      if (
        !allowed(await this.lastPromotionEmailAt(entry.userId, key, now, tx))
      ) {
        return { kind: 'limited' };
      }
      const claimToken = await claimLog(
        tx,
        {
          key,
          type: PROMOTION_EMAIL_TYPE,
          eventId: entry.eventId,
          userId: entry.userId,
        },
        now,
      );
      return claimToken ? { kind: 'claimed', claimToken } : { kind: 'busy' };
    });
  }

  /** The log row is final already: sent, or out of attempts. */
  async isEmailSettled(key: string): Promise<boolean> {
    const row = await this.prisma.notificationLog.findUnique({
      where: { key },
      select: { sentAt: true, attempts: true },
    });
    return (
      row !== null &&
      (row.sentAt !== null || row.attempts >= MAX_SCHEDULED_EMAIL_ATTEMPTS)
    );
  }

  markSent(key: string, claimToken: string, now: Date): Promise<void> {
    return markLogSent(this.prisma, key, claimToken, now);
  }

  release(key: string, claimToken: string): Promise<void> {
    return releaseLog(this.prisma, key, claimToken);
  }

  async markEmailed(promotionId: string, now: Date): Promise<void> {
    await this.prisma.eventPromotion.update({
      where: { id: promotionId },
      data: { emailedAt: now },
    });
  }
}
