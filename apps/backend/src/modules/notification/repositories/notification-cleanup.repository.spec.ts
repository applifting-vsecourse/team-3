import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import {
  NotificationCleanupRepository,
  READ_NOTIFICATION_RETENTION_DAYS,
  staleNotificationsWhere,
} from './notification-cleanup.repository';

const now = new Date('2026-12-05T12:00:00.000Z');

describe('staleNotificationsWhere (#399)', () => {
  it('keeps 90 days from when it was read', () => {
    expect(READ_NOTIFICATION_RETENTION_DAYS).toBe(90);
    expect(staleNotificationsWhere(now)).toEqual({
      readAt: { lt: new Date('2026-09-06T12:00:00.000Z') },
    });
  });
});

describe('NotificationCleanupRepository (#399)', () => {
  it('deletes by that filter and returns how many', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.notification.deleteMany.mockResolvedValue({ count: 7 });

    const count = await new NotificationCleanupRepository(prisma).deleteStale(
      now,
    );

    expect(count).toBe(7);
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: staleNotificationsWhere(now),
    });
  });
});
