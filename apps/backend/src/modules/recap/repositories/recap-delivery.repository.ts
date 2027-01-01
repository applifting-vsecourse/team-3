import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import {
  claimLog,
  markLogSent,
  MAX_SCHEDULED_EMAIL_ATTEMPTS,
  releaseLog,
} from '@/modules/notification/repositories/notification-log';
import { composeRecapInApp } from '@/modules/recap/domain/recap-message';
import type { RecapPeriod } from '@/modules/recap/domain/recap-period';
import { Injectable } from '@nestjs/common';

const TYPE = 'month-recap';
const BATCH = 100;

export const recapEmailKey = (period: string, userId: string): string =>
  `${TYPE}:${period}:${userId}`;
const inAppKey = (period: string, userId: string): string =>
  `${TYPE}-in-app:${period}:${userId}`;

/** No address here: a page is minutes old by its last e-mail, `findAddress` has the current one. */
export type RecapRecipient = { id: string; emailRecap: boolean };

/** Whoever finished signing up and was here for a part of the month. */
const recipientWhere = (period: RecapPeriod): Prisma.UserWhereInput => ({
  createdAt: { lt: period.to },
  emailVerified: true,
  onboardingCompletedAt: { not: null },
  deletedAt: null,
  blockedAt: null,
});

@Injectable()
export class RecapDeliveryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** A page at a time, by id: a page with everyone done already still leads to the next one. */
  findRecipients(
    period: RecapPeriod,
    after: string | undefined,
  ): Promise<RecapRecipient[]> {
    return this.prisma.user.findMany({
      where: {
        ...recipientWhere(period),
        ...(after && { id: { gt: after } }),
      },
      select: { id: true, emailRecap: true },
      orderBy: { id: 'asc' },
      take: BATCH,
    });
  }

  /**
   * Where the e-mail goes, asked right before sending it: null for whoever turned it off, was
   * blocked or deleted the account since the page was read.
   */
  async findAddress(
    period: RecapPeriod,
    userId: string,
  ): Promise<string | null> {
    const user = await this.prisma.user.findFirst({
      where: { ...recipientWhere(period), id: userId, emailRecap: true },
      select: { email: true },
    });
    return user?.email ?? null;
  }

  /**
   * Of these, whose e-mail is still to be sent: one query for a page, so the later ticks don't
   * claim everyone again. Only a filter, `claimEmail` decides between two instances.
   */
  async findWaiting(
    period: string,
    userIds: string[],
    now: Date,
  ): Promise<string[]> {
    if (userIds.length === 0) return [];
    const done = await this.prisma.notificationLog.findMany({
      where: {
        key: { in: userIds.map((userId) => recapEmailKey(period, userId)) },
        OR: [
          { sentAt: { not: null } },
          { attempts: { gte: MAX_SCHEDULED_EMAIL_ATTEMPTS } },
          { lockedUntil: { gt: now } },
        ],
      },
      select: { key: true },
    });
    const keys = new Set(done.map(({ key }) => key));
    return userIds.filter((userId) => !keys.has(recapEmailKey(period, userId)));
  }

  /**
   * The upozornění, once per person and month: the send log's unique key decides, in one
   * transaction with writing it, so a restart or a second instance adds no other.
   */
  async notify(period: string, userIds: string[], now: Date): Promise<void> {
    const keys = userIds.map((userId) => inAppKey(period, userId));
    await this.prisma.$transaction(async (tx) => {
      const fresh = await tx.notificationLog.createManyAndReturn({
        data: userIds.map((userId, index) => ({
          key: keys[index],
          type: `${TYPE}-in-app`,
          userId,
          sentAt: now,
        })),
        skipDuplicates: true,
        select: { userId: true },
      });
      if (fresh.length === 0) return;
      const message = composeRecapInApp(period);
      await tx.notification.createMany({
        data: fresh.flatMap(({ userId }) =>
          userId ? [{ userId, ...message, createdAt: now }] : [],
        ),
      });
    });
  }

  claimEmail(
    period: string,
    userId: string,
    now: Date,
  ): Promise<string | null> {
    return claimLog(
      this.prisma,
      {
        key: recapEmailKey(period, userId),
        type: TYPE,
        eventId: null,
        userId,
      },
      now,
    );
  }

  markSent(key: string, claimToken: string, now: Date): Promise<void> {
    return markLogSent(this.prisma, key, claimToken, now);
  }

  release(key: string, claimToken: string): Promise<void> {
    return releaseLog(this.prisma, key, claimToken);
  }
}
