import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import {
  claimLog,
  findUnavailableLogKeys,
  markLogSent,
  releaseLog,
} from '@/modules/notification/repositories/notification-log';
import { Injectable } from '@nestjs/common';

/**
 * How far back a started event still gets its waiting requests told (#465).
 * A tick runs every 15 minutes; a day covers a restart or an outage without
 * telling people about an event long over (or, on the first run, every old
 * request at once).
 */
export const EXPIRED_REQUEST_LOOKBACK_MS = 24 * 3600_000;

export type ExpiredRequests = { eventId: string; userIds: string[] };

/** One send log row per applicant and event (review #506). */
export const expiredRequestKey = (eventId: string, userId: string): string =>
  `request-expired:${eventId}:${userId}`;

/** A waiting request on a published event that started in the last day. */
export const expiredRequestsWhere = (
  now: Date,
): Prisma.ParticipationWhereInput => ({
  status: 'pending',
  event: {
    status: 'published',
    startsAt: {
      lte: now,
      gt: new Date(now.getTime() - EXPIRED_REQUEST_LOOKBACK_MS),
    },
  },
});

@Injectable()
export class ExpiredRequestRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Requests still waiting on a published event that started in the last
   * day, by event — without those the send log has as sent, out of attempts
   * or claimed right now, like the reminders (#405).
   */
  async findDue(now: Date): Promise<ExpiredRequests[]> {
    const pending = await this.prisma.participation.findMany({
      where: expiredRequestsWhere(now),
      select: { eventId: true, userId: true },
      orderBy: [{ eventId: 'asc' }, { userId: 'asc' }],
    });
    const byEvent = new Map<string, string[]>();
    for (const { eventId, userId } of pending) {
      byEvent.set(eventId, [...(byEvent.get(eventId) ?? []), userId]);
    }
    const due: ExpiredRequests[] = [];
    for (const [eventId, userIds] of byEvent) {
      const unavailable = await findUnavailableLogKeys(
        this.prisma,
        eventId,
        now,
      );
      const left = userIds.filter(
        (userId) => !unavailable.has(expiredRequestKey(eventId, userId)),
      );
      if (left.length) due.push({ eventId, userIds: left });
    }
    return due;
  }

  /** Still waiting once claimed: the applicant may have withdrawn meanwhile. */
  async isDue(eventId: string, userId: string, now: Date): Promise<boolean> {
    const count = await this.prisma.participation.count({
      where: { ...expiredRequestsWhere(now), eventId, userId },
    });
    return count > 0;
  }

  /** The upozornění is there already: a retry after a failed e-mail doesn't write it twice. */
  async hasInApp(eventId: string, userId: string): Promise<boolean> {
    const count = await this.prisma.notification.count({
      where: {
        userId,
        type: 'request_expired',
        targetType: 'event',
        targetId: eventId,
      },
    });
    return count > 0;
  }

  claim(eventId: string, userId: string, now: Date): Promise<string | null> {
    return claimLog(
      this.prisma,
      {
        key: expiredRequestKey(eventId, userId),
        type: 'request-expired',
        eventId,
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
