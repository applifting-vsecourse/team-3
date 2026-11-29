import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { ReportModerationRepository } from './report-moderation.repository';

const now = new Date('2026-11-29T20:00:00.000Z');

const setup = (): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: ReportModerationRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // the transaction client is the same mock
  prisma.$transaction.mockImplementation(((
    run: (tx: PrismaService) => Promise<unknown>,
  ) => run(prisma)) as never);
  return { prisma, repository: new ReportModerationRepository(prisma) };
};

describe('ReportModerationRepository (#542)', () => {
  it('lists the open reports with what was reported and who reported it', async () => {
    const { prisma, repository } = setup();
    const created = new Date('2026-11-29T10:00:00.000Z');
    prisma.report.findMany.mockResolvedValue([
      {
        id: 'r1',
        targetType: 'event',
        targetId: 'e1',
        reason: 'spam',
        comment: 'Prodává permanentky.',
        createdAt: created,
        reporter: { id: 'u1', name: 'Eva' },
      },
      {
        id: 'r2',
        targetType: 'user',
        targetId: 'gone',
        reason: 'dangerous',
        comment: null,
        createdAt: created,
        reporter: { id: 'u3', name: 'Petr' },
      },
    ] as never);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', title: 'Volejbal' },
    ] as never);
    prisma.user.findMany.mockResolvedValue([] as never);
    prisma.report.count.mockResolvedValue(2);

    await expect(repository.listOpen()).resolves.toEqual({
      openCount: 2,
      reports: [
        {
          id: 'r1',
          targetType: 'event',
          targetId: 'e1',
          targetLabel: 'Volejbal',
          targetBlocked: false,
          reason: 'spam',
          note: 'Prodává permanentky.',
          createdAt: created,
          reporter: { id: 'u1', name: 'Eva' },
        },
        {
          id: 'r2',
          targetType: 'user',
          targetId: 'gone',
          targetLabel: null,
          targetBlocked: false,
          reason: 'dangerous',
          note: null,
          createdAt: created,
          reporter: { id: 'u3', name: 'Petr' },
        },
      ],
    });
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'open', targetType: { in: ['event', 'user'] } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    );
  });

  // review #545: the queue shows 100, the heading says how many are open in all
  it('lists at most 100, and counts all open reports of events and users', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([] as never);
    prisma.event.findMany.mockResolvedValue([] as never);
    prisma.user.findMany.mockResolvedValue([] as never);
    prisma.report.count.mockResolvedValue(150);

    await expect(repository.listOpen()).resolves.toEqual({
      reports: [],
      openCount: 150,
    });
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100 }),
    );
    expect(prisma.report.count).toHaveBeenCalledWith({
      where: { status: 'open', targetType: { in: ['event', 'user'] } },
    });
  });

  // review #545: a blocked user's profile is „nenalezeno“, the queue says so instead of a link
  it('marks a reported user the superadmin blocked', async () => {
    const { prisma, repository } = setup();
    const created = new Date('2026-11-29T10:00:00.000Z');
    prisma.report.findMany.mockResolvedValue([
      {
        id: 'r1',
        targetType: 'user',
        targetId: 'u9',
        reason: 'spam',
        comment: null,
        createdAt: created,
        reporter: { id: 'u1', name: 'Eva' },
      },
    ] as never);
    prisma.event.findMany.mockResolvedValue([] as never);
    prisma.user.findMany.mockResolvedValue([
      { id: 'u9', name: 'Spammer', blockedAt: created },
    ] as never);
    prisma.report.count.mockResolvedValue(1);

    const { reports } = await repository.listOpen();

    expect(reports[0]).toMatchObject({
      targetLabel: 'Spammer',
      targetBlocked: true,
    });
  });

  it('resolves an open report under its lock, by whom and when', async () => {
    const { prisma, repository } = setup();
    prisma.report.findUnique.mockResolvedValue({ status: 'open' } as never);

    await expect(repository.resolve('r1', 'admin', now)).resolves.toBe(
      'resolved',
    );
    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.report.update).toHaveBeenCalledWith({
      where: { id: 'r1' },
      data: { status: 'resolved', resolvedAt: now, resolvedById: 'admin' },
    });
  });

  it('a resolved report stays as it was; an unknown one is null', async () => {
    const { prisma, repository } = setup();
    prisma.report.findUnique.mockResolvedValueOnce({
      status: 'resolved',
    } as never);
    await expect(repository.resolve('r1', 'admin', now)).resolves.toBe(
      'not-open',
    );
    prisma.report.findUnique.mockResolvedValueOnce(null);
    await expect(repository.resolve('nope', 'admin', now)).resolves.toBeNull();
    expect(prisma.report.update).not.toHaveBeenCalled();
  });
});
