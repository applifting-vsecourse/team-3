import { PrismaService } from '@/core/prisma/prisma.service';
import { NotificationType, Prisma } from '@/generated/prisma/client';
import { Injectable } from '@nestjs/common';

/** How long an upozornění stays in the table (#399, Figma C-07 „Po 90 dnech se smažou.“). */
export const NOTIFICATION_RETENTION_DAYS = 90;

/**
 * Upozornění on something that may still wait for the user's answer: the admin's
 * „Čeká na tebe“ (N13) must not lose an undecided request (review #633). Kept
 * whatever their age; they are few.
 */
export const KEPT_NOTIFICATION_TYPES: NotificationType[] = [
  'request_received',
  'group_join_request',
  'friend_request',
  'friend_invite_joined_request',
  'place_freed',
];

/**
 * Upozornění older than the retention, counted from when it came, read or not
 * (team decision 7. 12.), except the kinds that may still wait for an answer.
 */
export const staleNotificationsWhere = (
  now: Date,
): Prisma.NotificationWhereInput => ({
  createdAt: {
    lt: new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 24 * 3600_000),
  },
  type: { notIn: KEPT_NOTIFICATION_TYPES },
});

@Injectable()
export class NotificationCleanupRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Deletes the upozornění past the retention, returns how many. */
  async deleteStale(now: Date): Promise<number> {
    const { count } = await this.prisma.notification.deleteMany({
      where: staleNotificationsWhere(now),
    });
    return count;
  }
}
