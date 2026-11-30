import { PrismaService } from '@/core/prisma/prisma.service';
import { decideReport, NewReport } from '@/modules/report/domain/report';
import { mockDeep } from 'jest-mock-extended';
import { ReportRepository } from './report.repository';

const setup = (): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: ReportRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // the transaction client is the same mock
  prisma.$transaction.mockImplementation(((
    run: (tx: PrismaService) => Promise<unknown>,
  ) => run(prisma)) as never);
  prisma.report.findFirst.mockResolvedValue(null);
  return { prisma, repository: new ReportRepository(prisma) };
};

const eventReport: NewReport = {
  targetType: 'event',
  targetId: 'e1',
  reason: 'spam',
  note: 'Prodává tu permanentky.',
};
const userReport: NewReport = {
  targetType: 'user',
  targetId: 'u2',
  reason: 'dangerous',
  note: null,
};

describe('ReportRepository.create (#542)', () => {
  it('locks the reporter and writes an open report of a visible event', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue({
      organizerUserId: 'org',
    } as never);

    await expect(
      repository.create('u1', eventReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });

    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.event.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'e1', status: { in: ['published', 'cancelled'] } },
      }),
    );
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: {
        reporterId: 'u1',
        targetType: 'event',
        targetId: 'e1',
        reason: 'spam',
        comment: 'Prodává tu permanentky.',
      },
    });
  });

  it('a second open report of the same target writes nothing', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue({
      organizerUserId: 'org',
    } as never);
    prisma.report.findFirst.mockResolvedValue({ id: 'r1' } as never);

    await expect(
      repository.create('u1', eventReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'duplicate' });

    expect(prisma.report.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          reporterId: 'u1',
          targetType: 'event',
          targetId: 'e1',
          status: 'open',
        },
      }),
    );
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('the organizer of the event is refused, nothing written', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue({
      organizerUserId: 'u1',
    } as never);

    await expect(
      repository.create('u1', eventReport, decideReport),
    ).resolves.toEqual({ ok: false, refusal: 'OWN_EVENT' });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('an unknown, hidden or deleted event is null', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue(null);

    await expect(
      repository.create('u1', eventReport, decideReport),
    ).resolves.toBeNull();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('a members-only event is null outside the group, like an unknown one', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue({
      organizerUserId: 'org',
      visibility: 'members',
      groupId: 'g1',
    } as never);

    prisma.groupMember.findUnique.mockResolvedValueOnce(null);
    await expect(
      repository.create('u1', eventReport, decideReport),
    ).resolves.toBeNull();
    prisma.groupMember.findUnique.mockResolvedValueOnce({
      status: 'pending',
    } as never);
    await expect(
      repository.create('u1', eventReport, decideReport),
    ).resolves.toBeNull();
    expect(prisma.groupMember.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { groupId_userId: { groupId: 'g1', userId: 'u1' } },
      }),
    );
    expect(prisma.report.create).not.toHaveBeenCalled();

    prisma.groupMember.findUnique.mockResolvedValueOnce({
      status: 'active',
    } as never);
    await expect(
      repository.create('u1', eventReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });
  });

  it('reports a user with a public profile, not a blocked or deleted one', async () => {
    const { prisma, repository } = setup();
    prisma.user.findFirst.mockResolvedValueOnce({ id: 'u2' } as never);

    await expect(
      repository.create('u1', userReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u2', deletedAt: null, blockedAt: null },
      }),
    );

    prisma.user.findFirst.mockResolvedValueOnce(null);
    await expect(
      repository.create('u1', userReport, decideReport),
    ).resolves.toBeNull();
  });

  it('nobody reports themselves', async () => {
    const { prisma, repository } = setup();
    prisma.user.findFirst.mockResolvedValue({ id: 'u1' } as never);

    await expect(
      repository.create('u1', { ...userReport, targetId: 'u1' }, decideReport),
    ).resolves.toEqual({ ok: false, refusal: 'CANNOT_REPORT_SELF' });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });
});
