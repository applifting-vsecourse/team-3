import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { NotificationCenterRepository } from './notification-center.repository';

const now = new Date('2026-11-21T10:00:00.000Z');

const setup = (): {
  prisma: DeepMockProxy<PrismaService>;
  repository: NotificationCenterRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // nobody blocked by the superadmin unless a test says so
  prisma.user.findMany.mockResolvedValue([]);
  // nor an event hidden
  prisma.event.findMany.mockResolvedValue([]);
  return { prisma, repository: new NotificationCenterRepository(prisma) };
};

describe('NotificationCenterRepository (#86)', () => {
  it('lists only the user’s own, newest first, as many as asked', async () => {
    const { prisma, repository } = setup();
    prisma.notification.findMany.mockResolvedValue([]);

    await repository.list('u1', 50);

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u1' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 50,
      }),
    );
  });

  describe('the history (#596)', () => {
    it('pages after a cursor of the user’s own: older, or the same moment and a smaller id', async () => {
      const { prisma, repository } = setup();
      const at = new Date('2026-11-20T10:00:00.000Z');
      prisma.notification.findFirst.mockResolvedValue({
        createdAt: at,
      } as never);
      prisma.notification.findMany.mockResolvedValue([]);

      await repository.list('u1', 51, 'n7');

      expect(prisma.notification.findFirst).toHaveBeenCalledWith({
        where: { id: 'n7', userId: 'u1' },
        select: { createdAt: true },
      });
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          // AND, not a spread: the visible rows' own OR (hidden events) must stay
          where: {
            AND: [
              { userId: 'u1' },
              {
                OR: [
                  { createdAt: { lt: at } },
                  { createdAt: at, id: { lt: 'n7' } },
                ],
              },
            ],
          },
          take: 51,
        }),
      );
    });

    it('a cursor that is gone or somebody else’s has no page after it', async () => {
      const { prisma, repository } = setup();
      prisma.notification.findFirst.mockResolvedValue(null);

      await expect(repository.list('u1', 51, 'other')).resolves.toEqual([]);
      expect(prisma.notification.findMany).not.toHaveBeenCalled();
    });
  });

  it('counts the user’s unread ones', async () => {
    const { prisma, repository } = setup();
    prisma.notification.count.mockResolvedValue(3);

    await expect(repository.countUnread('u1')).resolves.toBe(3);
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { userId: 'u1', readAt: null },
    });
  });

  it('leaves out, in the list and the count, what is about someone the superadmin blocked (QA-A110)', async () => {
    const { prisma, repository } = setup();
    prisma.user.findMany.mockResolvedValue([{ id: 'x' }] as never);
    prisma.notification.findMany.mockResolvedValue([]);
    prisma.notification.count.mockResolvedValue(0);
    const visible = {
      userId: 'u1',
      AND: [
        { OR: [{ actorId: null }, { actorId: { notIn: ['x'] } }] },
        {
          OR: [{ targetType: { not: 'user' } }, { targetId: { notIn: ['x'] } }],
        },
      ],
    };

    await repository.list('u1', 50);
    await repository.countUnread('u1');

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { blockedAt: { not: null } },
      select: { id: true },
    });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: visible }),
    );
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { ...visible, readAt: null },
    });
  });

  it('leaves out the older ones about an event the superadmin hid, not „Akce už není dostupná“ (QA-A111)', async () => {
    const { prisma, repository } = setup();
    prisma.event.findMany.mockResolvedValue([{ id: 'e-hidden' }] as never);
    prisma.notification.count.mockResolvedValue(0);

    await repository.countUnread('u1');

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: { status: 'hidden' },
      select: { id: true },
    });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        AND: [
          {
            OR: [
              { targetType: { not: 'event' } },
              { targetId: { notIn: ['e-hidden'] } },
              { type: { in: ['event_hidden', 'event_hidden_organizer'] } },
            ],
          },
        ],
        readAt: null,
      },
    });
  });

  it('marks one of the user’s own as read', async () => {
    const { prisma, repository } = setup();
    prisma.notification.updateMany.mockResolvedValue({ count: 1 });

    await expect(repository.markRead('u1', 'n1', now)).resolves.toBe(true);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: 'n1', userId: 'u1', readAt: null },
      data: { readAt: now },
    });
  });

  it('one already read keeps its time and still counts as done', async () => {
    const { prisma, repository } = setup();
    prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    prisma.notification.count.mockResolvedValue(1);

    await expect(repository.markRead('u1', 'n1', now)).resolves.toBe(true);
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { id: 'n1', userId: 'u1' },
    });
  });

  it('somebody else’s (or none) is never touched and reported as missing', async () => {
    const { prisma, repository } = setup();
    prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    prisma.notification.count.mockResolvedValue(0);

    await expect(repository.markRead('u2', 'n1', now)).resolves.toBe(false);
  });

  it('marks all of the user’s unread ones and says how many', async () => {
    const { prisma, repository } = setup();
    prisma.notification.updateMany.mockResolvedValue({ count: 4 });

    await expect(repository.markAllRead('u1', now)).resolves.toBe(4);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', readAt: null },
      data: { readAt: now },
    });
  });

  it('a deleted account has no e-mail settings: its row stays, anonymized (B-080, QA-A059)', async () => {
    const { prisma, repository } = setup();
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(repository.findEmailPreferences('u1')).resolves.toBeNull();
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u1', deletedAt: null } }),
    );
  });
});
