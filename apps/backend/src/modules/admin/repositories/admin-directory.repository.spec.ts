import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { AdminDirectoryRepository } from './admin-directory.repository';
import { BLOCKED_ORGANIZER_REASON } from './user-moderation.repository';

const now = new Date('2026-12-06T10:00:00.000Z');

const setup = (): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: AdminDirectoryRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  prisma.report.findMany.mockResolvedValue([
    { targetType: 'event', targetId: 'e1', reason: 'spam' },
    { targetType: 'event', targetId: 'e1', reason: 'fraud' },
  ] as never);
  prisma.event.findMany.mockResolvedValue([]);
  prisma.moderationAction.findMany.mockResolvedValue([]);
  return { prisma, repository: new AdminDirectoryRepository(prisma) };
};

describe('AdminDirectoryRepository.listEvents (#353)', () => {
  it('puts the reported first, then the coming soonest first, then the past newest first', async () => {
    const { prisma, repository } = setup();
    // 1 reported, 30 coming, 5 past: page 2 is the last 11 coming and the 5 past
    prisma.event.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(30)
      .mockResolvedValueOnce(5)
      .mockResolvedValue(0);

    const page = await repository.listEvents('all', undefined, 2, now);

    expect(page.total).toBe(36);
    const calls = prisma.event.findMany.mock.calls.map(([args]) => args);
    // the reported segment is past on page 2: no query for it
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      skip: 19,
      take: 11,
    });
    expect(JSON.stringify(calls[0]?.where)).toContain('"gte"');
    expect(calls[1]).toMatchObject({
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      skip: 0,
      take: 5,
    });
    expect(JSON.stringify(calls[1]?.where)).toContain('"lt"');
  });

  it('counts each filter chip with the same search', async () => {
    const { prisma, repository } = setup();
    prisma.event.count.mockResolvedValue(2);

    const page = await repository.listEvents('published', 'volejbal', 1, now);

    expect(page.counts).toEqual({
      all: 2,
      published: 2,
      hidden: 2,
      cancelled: 2,
      reported: 2,
    });
    // three segments and five chips
    expect(prisma.event.count).toHaveBeenCalledTimes(8);
    for (const [args] of prisma.event.count.mock.calls)
      expect(JSON.stringify(args)).toContain('volejbal');
  });
});

describe('AdminDirectoryRepository.listEvents › Deaktivované (review #676)', () => {
  const row = (id: string): Record<string, unknown> => ({
    id,
    title: id,
    startsAt: new Date('2026-11-01T10:00:00Z'),
    maxParticipants: null,
    offAppCount: 0,
    status: 'hidden',
    cancelledAt: null,
    activity: { name: 'Volejbal' },
    locality: { name: 'Praha' },
    organizer: { id: 'o', name: 'Org' },
    group: null,
    _count: { participations: 0 },
  });

  it('the newest deactivation first, its date from the unreverted `hide_event`', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([]);
    prisma.event.count.mockResolvedValue(2);
    prisma.event.findMany
      .mockResolvedValueOnce([
        { id: 'old', startsAt: new Date('2026-12-20T10:00:00Z') },
        { id: 'new', startsAt: new Date('2026-11-01T10:00:00Z') },
      ] as never)
      .mockResolvedValueOnce([row('old'), row('new')] as never);
    prisma.moderationAction.findMany.mockResolvedValue([
      {
        targetId: 'new',
        createdAt: new Date('2026-12-05T10:00:00Z'),
        reason: 'Spam',
        admin: null,
      },
      {
        targetId: 'old',
        createdAt: new Date('2026-11-20T10:00:00Z'),
        reason: 'Spam',
        admin: null,
      },
    ] as never);

    const page = await repository.listEvents('hidden', undefined, 1, now);

    expect(page.items.map((event) => event.id)).toEqual(['new', 'old']);
    expect(page.total).toBe(2);
    expect(prisma.moderationAction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: 'hide_event',
          revertedAt: null,
        }),
      }),
    );
  });
  it('lists an event a block deactivated (QA-A025) with when and who: the block writes the same `hide_event` (review #676)', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([]);
    prisma.event.count.mockResolvedValue(1);
    prisma.event.findMany
      .mockResolvedValueOnce([
        { id: 'blocked', startsAt: new Date('2026-12-20T10:00:00Z') },
      ] as never)
      .mockResolvedValueOnce([row('blocked')] as never);
    // what UserModerationRepository.blockUser writes for each upcoming event it hides
    prisma.moderationAction.findMany.mockResolvedValue([
      {
        targetId: 'blocked',
        createdAt: new Date('2026-12-06T09:00:00Z'),
        reason: `${BLOCKED_ORGANIZER_REASON} Spam`,
        admin: { id: 'a', name: 'Ondřej Vlk' },
      },
    ] as never);

    const page = await repository.listEvents('hidden', undefined, 1, now);

    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({
      id: 'blocked',
      hidden: {
        at: new Date('2026-12-06T09:00:00Z'),
        by: { id: 'a', name: 'Ondřej Vlk' },
      },
    });
  });
});

describe('AdminDirectoryRepository.listUsers › Zablokovaní (review #676)', () => {
  it('the newest block first', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([]);
    prisma.groupMember.findMany.mockResolvedValue([]);
    prisma.rating.findMany.mockResolvedValue([]);
    prisma.participantRating.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(1);
    prisma.user.findMany.mockResolvedValue([]);

    await repository.listUsers('blocked', undefined, 1, now);

    expect(prisma.user.findMany.mock.calls[0]?.[0]).toMatchObject({
      orderBy: [{ blockedAt: 'desc' }, { id: 'asc' }],
    });
  });
});

describe('AdminDirectoryRepository.openReportCount (review #353)', () => {
  it('counts only the open reports, with no other query: the header asks on every page', async () => {
    const { prisma, repository } = setup();
    prisma.report.count.mockResolvedValue(4);

    await expect(repository.openReportCount()).resolves.toBe(4);
    expect(prisma.report.count).toHaveBeenCalledWith({
      where: { status: 'open' },
    });
    expect(prisma.event.count).not.toHaveBeenCalled();
    expect(prisma.user.count).not.toHaveBeenCalled();
    expect(prisma.group.count).not.toHaveBeenCalled();
  });
});

describe('AdminDirectoryRepository.eventDetail (#353)', () => {
  it('is null for no such event or a deleted one', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue(null);

    await expect(repository.eventDetail('gone')).resolves.toBeNull();
    expect(prisma.event.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'gone', status: { not: 'deleted' } },
      }),
    );
  });
});

describe('AdminDirectoryRepository.userDetail (#353)', () => {
  it('is null for a deleted account', async () => {
    const { prisma, repository } = setup();
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(repository.userDetail('u1', now)).resolves.toBeNull();
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u1', deletedAt: null } }),
    );
  });

  it('the block reason is its latest unreverted `block_user`, not `User.blockedReason` (review #676)', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([]);
    prisma.group.findMany.mockResolvedValue([]);
    prisma.groupMember.findMany.mockResolvedValue([]);
    prisma.rating.findMany.mockResolvedValue([]);
    prisma.participantRating.findMany.mockResolvedValue([]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.report.count.mockResolvedValue(0);
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      name: 'Spam Spamovič',
      nickname: 'Spam',
      email: 'spam@example.com',
      createdAt: new Date('2026-11-01T10:00:00Z'),
      blockedAt: new Date('2026-12-01T10:00:00Z'),
      role: 'user',
      _count: { organizedEvents: 0, groupMemberships: 0 },
    } as never);
    prisma.moderationAction.findMany.mockImplementation(((args: {
      where: { type?: string };
    }) =>
      Promise.resolve(
        args.where.type === 'block_user'
          ? [
              {
                targetId: 'u1',
                createdAt: new Date('2026-12-01T10:00:00Z'),
                reason: 'Posílá spam do zpráv skupin.',
                admin: { id: 'a', name: 'Adela' },
              },
            ]
          : [],
      )) as never);

    const user = await repository.userDetail('u1', now);

    expect(user?.blockedReason).toBe('Posílá spam do zpráv skupin.');
    expect(user?.blocked).toEqual({
      at: new Date('2026-12-01T10:00:00Z'),
      by: { id: 'a', name: 'Adela' },
    });
    expect(prisma.moderationAction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          type: 'block_user',
          targetId: { in: ['u1'] },
          revertedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  });
});
