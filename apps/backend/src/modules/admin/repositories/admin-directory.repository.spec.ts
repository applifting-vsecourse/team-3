import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { AdminDirectoryRepository } from './admin-directory.repository';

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

    const page = await repository.listEvents('hidden', 'volejbal', 1, now);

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
});
