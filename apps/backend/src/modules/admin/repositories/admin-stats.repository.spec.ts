import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { AdminStatsRepository } from './admin-stats.repository';

const now = new Date('2026-12-09T14:00:00Z');

const setup = (): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: AdminStatsRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  prisma.report.aggregate.mockResolvedValue({
    _count: { _all: 9 },
    _min: { createdAt: new Date('2026-12-05T10:00:00Z') },
  } as never);
  prisma.report.findMany
    // the open targets
    .mockResolvedValueOnce([
      { targetType: 'event', targetId: 'e1' },
      { targetType: 'user', targetId: 'u1' },
    ] as never)
    // the reports closed in 30 days
    .mockResolvedValueOnce([
      {
        createdAt: new Date('2026-12-01T10:00:00Z'),
        resolvedAt: new Date('2026-12-02T10:00:00Z'),
      },
    ] as never);
  prisma.event.count.mockResolvedValueOnce(128).mockResolvedValueOnce(114);
  prisma.event.findMany
    // new in 7 days
    .mockResolvedValueOnce([
      { organizerUserId: 'u1', groupId: null },
      { organizerUserId: 'u1', groupId: null },
      { organizerUserId: 'u2', groupId: 'g1' },
      { organizerUserId: 'u3', groupId: 'g1' },
    ] as never)
    // created in the 8 weeks
    .mockResolvedValueOnce([
      { createdAt: new Date('2026-12-08T10:00:00Z') },
    ] as never);
  prisma.user.count
    .mockResolvedValueOnce(23)
    .mockResolvedValueOnce(189)
    .mockResolvedValueOnce(1);
  (prisma.event.groupBy as unknown as jest.Mock)
    .mockResolvedValueOnce([{ activityId: 'a1', _count: { _all: 61 } }])
    .mockResolvedValueOnce([{ localityId: 'l1', _count: { _all: 142 } }]);
  prisma.activity.findMany.mockResolvedValue([
    { id: 'a1', name: 'Běh' },
  ] as never);
  prisma.locality.findMany.mockResolvedValue([
    {
      id: 'l1',
      name: 'Praha 3',
      parentId: 'p',
      parent: { id: 'p', name: 'Praha', parentId: null },
    },
  ] as never);
  prisma.moderationAction.findMany.mockResolvedValue([
    { type: 'hide_event', revertedAt: null },
    { type: 'hide_group', revertedAt: new Date() },
    { type: 'block_user', revertedAt: null },
    { type: 'dismiss_reports', revertedAt: null },
    { type: 'delete_rating', revertedAt: null },
  ] as never);
  return { prisma, repository: new AdminStatsRepository(prisma) };
};

describe('AdminStatsRepository.counts (#353, Figma S-03)', () => {
  it('puts the numbers of the tab together', async () => {
    const { repository } = setup();

    const stats = await repository.counts(now);

    expect(stats.openReports).toEqual({
      count: 9,
      targets: 2,
      oldestAt: new Date('2026-12-05T10:00:00Z'),
    });
    expect(stats.eventsThisWeek).toEqual({ count: 128, lastWeek: 114 });
    // a group's event counts to the group, not to its admin
    expect(stats.newEvents).toEqual({ count: 4, organizers: 1, groups: 1 });
    expect(stats.newUsers).toEqual({ count: 23, total: 189, blocked: 1 });
    expect(stats.resolution).toEqual({
      averageHours: 24,
      total: 1,
      withinGoal: 1,
    });
    expect(stats.weekly[stats.weekly.length - 1].count).toBe(1);
    expect(stats.activities).toEqual([{ name: 'Běh', count: 61 }]);
    expect(stats.places).toEqual([{ name: 'Praha', count: 142 }]);
    expect(stats.decisions).toEqual({
      total: 5,
      deactivations: 2,
      blocks: 1,
      dismissals: 1,
      deletedRatings: 1,
      reverted: 1,
    });
  });

  it('counts only top-level interventions: what a block or a group hid belongs to it', async () => {
    const { prisma, repository } = setup();

    await repository.counts(now);

    expect(prisma.moderationAction.findMany).toHaveBeenCalledWith({
      where: { parentId: null, createdAt: { gte: expect.any(Date) } },
      select: { type: true, revertedAt: true },
    });
  });
});
