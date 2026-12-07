import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import {
  NOTIFICATION_RETENTION_DAYS,
  NotificationCleanupRepository,
  staleNotificationsWhere,
} from './notification-cleanup.repository';

const now = new Date('2026-12-05T12:00:00.000Z');

describe('staleNotificationsWhere (#399)', () => {
  it('90 days from when it came, read or unread (Figma C-07)', () => {
    expect(NOTIFICATION_RETENTION_DAYS).toBe(90);
    const where = staleNotificationsWhere(now);
    expect(where.createdAt).toEqual({
      lt: new Date('2026-09-06T12:00:00.000Z'),
    });
    // nothing about readAt: an unread one goes too, the promise holds for everyone
    expect(where).not.toHaveProperty('readAt');
  });

  it('keeps what may still wait for an answer (review #633)', () => {
    expect(staleNotificationsWhere(now).type).toEqual({
      notIn: [
        'request_received',
        'group_join_request',
        'friend_request',
        'friend_invite_joined_request',
        'place_freed',
      ],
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
