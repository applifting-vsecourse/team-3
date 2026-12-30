import { PrismaService } from '@/core/prisma/prisma.service';
import {
  claimLog,
  markLogSent,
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

export type RecapRecipient = { id: string; email: string; emailRecap: boolean };

@Injectable()
export class RecapDeliveryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Whoever finished signing up and was here for a part of the month, a page at a time. */
  findRecipients(
    period: RecapPeriod,
    after: string | undefined,
  ): Promise<RecapRecipient[]> {
    return this.prisma.user.findMany({
      where: {
        createdAt: { lt: period.to },
        emailVerified: true,
        onboardingCompletedAt: { not: null },
        deletedAt: null,
        blockedAt: null,
        ...(after && { id: { gt: after } }),
      },
      select: { id: true, email: true, emailRecap: true },
      orderBy: { id: 'asc' },
      take: BATCH,
    });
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
