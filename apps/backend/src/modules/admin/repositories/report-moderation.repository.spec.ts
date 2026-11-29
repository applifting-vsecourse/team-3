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

    await expect(repository.listOpen()).resolves.toEqual([
      {
        id: 'r1',
        targetType: 'event',
        targetId: 'e1',
        targetLabel: 'Volejbal',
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
        reason: 'dangerous',
        note: null,
        createdAt: created,
        reporter: { id: 'u3', name: 'Petr' },
      },
    ]);
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'open', targetType: { in: ['event', 'user'] } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    );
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
