import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import {
  expiredRequestKey,
  ExpiredRequestRepository,
} from './expired-request.repository';

// #465: requests left waiting when the event started, each applicant told once (review #506)
describe('ExpiredRequestRepository', () => {
  const now = new Date('2026-11-28T18:00:00.000Z');
  const dueWhere = {
    status: 'pending',
    event: {
      status: 'published',
      startsAt: {
        lte: now,
        gt: new Date('2026-11-27T18:00:00.000Z'),
      },
    },
  };

  it('keys the send log by event and applicant', () => {
    expect(expiredRequestKey('e1', 'u1')).toBe('request-expired:e1:u1');
  });

  it('takes waiting requests of published events started in the last day', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.participation.findMany.mockResolvedValue([]);

    await expect(
      new ExpiredRequestRepository(prisma).findDue(now),
    ).resolves.toEqual([]);

    expect(prisma.participation.findMany).toHaveBeenCalledWith({
      where: dueWhere,
      select: { eventId: true, userId: true },
      orderBy: [{ eventId: 'asc' }, { userId: 'asc' }],
    });
    // nothing waiting: the send log isn't read
    expect(prisma.notificationLog.findMany).not.toHaveBeenCalled();
  });

  it('groups them by event and leaves out what the send log has as unavailable', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.participation.findMany.mockResolvedValue([
      { eventId: 'e1', userId: 'u1' },
      { eventId: 'e1', userId: 'u2' },
      { eventId: 'e2', userId: 'u1' },
      { eventId: 'e3', userId: 'u3' },
    ] as never);
    prisma.notificationLog.findMany.mockImplementation((({
      where,
    }: {
      where: { eventId: string };
    }) =>
      Promise.resolve(
        where.eventId === 'e1'
          ? [{ key: 'request-expired:e1:u2' }]
          : where.eventId === 'e3'
            ? [{ key: 'request-expired:e3:u3' }]
            : [],
      )) as never);

    await expect(
      new ExpiredRequestRepository(prisma).findDue(now),
    ).resolves.toEqual([
      { eventId: 'e1', userIds: ['u1'] },
      { eventId: 'e2', userIds: ['u1'] },
    ]);
    expect(prisma.notificationLog.findMany).toHaveBeenCalledTimes(3);
  });

  it('claims through the send log with the request-expired key', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.notificationLog.createMany.mockResolvedValue({ count: 1 });
    prisma.notificationLog.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      new ExpiredRequestRepository(prisma).claim('e1', 'u1', now),
    ).resolves.toEqual(expect.any(String));
    expect(prisma.notificationLog.createMany).toHaveBeenCalledWith({
      data: {
        key: 'request-expired:e1:u1',
        type: 'request-expired',
        eventId: 'e1',
        userId: 'u1',
      },
      skipDuplicates: true,
    });
  });

  it('a claim another worker holds is not taken', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.notificationLog.createMany.mockResolvedValue({ count: 0 });
    prisma.notificationLog.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      new ExpiredRequestRepository(prisma).claim('e1', 'u1', now),
    ).resolves.toBeNull();
  });

  it('isDue re-checks that one request is still waiting', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.participation.count.mockResolvedValue(0);

    await expect(
      new ExpiredRequestRepository(prisma).isDue('e1', 'u1', now),
    ).resolves.toBe(false);
    expect(prisma.participation.count).toHaveBeenCalledWith({
      where: { ...dueWhere, eventId: 'e1', userId: 'u1' },
    });
  });

  it('hasInApp looks for the applicant’s request_expired upozornění of the event', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.notification.count.mockResolvedValue(1);

    await expect(
      new ExpiredRequestRepository(prisma).hasInApp('e1', 'u1'),
    ).resolves.toBe(true);
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        type: 'request_expired',
        targetType: 'event',
        targetId: 'e1',
      },
    });
  });
});
