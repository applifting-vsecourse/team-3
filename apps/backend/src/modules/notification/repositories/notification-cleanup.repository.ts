import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { Injectable } from '@nestjs/common';

/** How long a read upozornění stays in the table (#399). */
export const READ_NOTIFICATION_RETENTION_DAYS = 90;

/**
 * Read upozornění older than the retention, counted from when it was read.
 * An unread one is never deleted, however old: it still waits for its owner.
 */
export const staleNotificationsWhere = (
  now: Date,
): Prisma.NotificationWhereInput => ({
  readAt: {
    lt: new Date(
      now.getTime() - READ_NOTIFICATION_RETENTION_DAYS * 24 * 3600_000,
    ),
  },
});

@Injectable()
export class NotificationCleanupRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Deletes the read upozornění past the retention, returns how many. */
  async deleteStale(now: Date): Promise<number> {
    const { count } = await this.prisma.notification.deleteMany({
      where: staleNotificationsWhere(now),
    });
    return count;
  }
}
