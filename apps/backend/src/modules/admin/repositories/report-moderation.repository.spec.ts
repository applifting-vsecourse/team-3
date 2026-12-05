import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { ReportModerationRepository } from './report-moderation.repository';

const now = new Date('2026-11-29T20:00:00.000Z');

const mockTargets = (
  prisma: ReturnType<typeof mockDeep<PrismaService>>,
): void => {
  prisma.event.findMany.mockResolvedValue([] as never);
  prisma.user.findMany.mockResolvedValue([] as never);
  prisma.group.findMany.mockResolvedValue([] as never);
  prisma.rating.findMany.mockResolvedValue([] as never);
  prisma.participantRating.findMany.mockResolvedValue([] as never);
};

const report = (
  id: string,
  targetType: string,
  targetId: string,
): Record<string, unknown> => ({
  id,
  targetType,
  targetId,
  reason: 'inappropriate',
  comment: null,
  createdAt: new Date('2026-11-29T10:00:00.000Z'),
  reporter: { id: 'u1', name: 'Eva' },
});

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

describe('ReportModerationRepository (#542, #67)', () => {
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
    mockTargets(prisma);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', title: 'Volejbal', status: 'published' },
    ] as never);
    prisma.report.count.mockResolvedValue(2);

    await expect(repository.listOpen()).resolves.toEqual({
      openCount: 2,
      reports: [
        {
          id: 'r1',
          targetType: 'event',
          targetId: 'e1',
          targetLabel: 'Volejbal',
          targetState: 'active',
          rating: null,
          reported: null,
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
          targetState: 'active',
          rating: null,
          reported: null,
          reason: 'dangerous',
          note: null,
          createdAt: created,
          reporter: { id: 'u3', name: 'Petr' },
        },
      ],
    });
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'open' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    );
  });

  // review #545: the queue shows 100, the heading says how many are open in all
  it('lists at most 100, and counts all open reports', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([] as never);
    mockTargets(prisma);
    prisma.report.count.mockResolvedValue(150);

    await expect(repository.listOpen()).resolves.toEqual({
      reports: [],
      openCount: 150,
    });
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100 }),
    );
    expect(prisma.report.count).toHaveBeenCalledWith({
      where: { status: 'open' },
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
    mockTargets(prisma);
    prisma.user.findMany.mockResolvedValue([
      { id: 'u9', name: 'Spammer', blockedAt: created, deletedAt: null },
    ] as never);
    prisma.report.count.mockResolvedValue(1);

    const { reports } = await repository.listOpen();

    expect(reports[0]).toMatchObject({
      targetLabel: 'Spammer',
      targetState: 'blocked',
    });
  });

  // review #545: a deleted account stays as „Smazaný uživatel“, its profile is „nenalezeno“
  it('a deleted account is gone, not a link to „Smazaný uživatel“', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([
      report('r1', 'user', 'u9'),
    ] as never);
    mockTargets(prisma);
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u9',
        name: 'Smazaný uživatel',
        blockedAt: null,
        deletedAt: new Date(),
      },
    ] as never);
    prisma.report.count.mockResolvedValue(1);

    const { reports } = await repository.listOpen();

    expect(reports[0]).toMatchObject({ targetLabel: null, rating: null });
  });

  it('a reported group with its name; a deactivated one says so (#67)', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([
      report('r1', 'group', 'g1'),
      report('r2', 'group', 'g2'),
      report('r3', 'group', 'gone'),
    ] as never);
    mockTargets(prisma);
    prisma.group.findMany.mockResolvedValue([
      { id: 'g1', name: 'Deskovky Nusle', status: 'active' },
      { id: 'g2', name: 'Nohejbal', status: 'inactive' },
    ] as never);
    prisma.report.count.mockResolvedValue(3);

    const { reports } = await repository.listOpen();

    expect(reports.map((r) => [r.targetLabel, r.targetState])).toEqual([
      ['Deskovky Nusle', 'active'],
      ['Nohejbal', 'deactivated'],
      [null, 'active'],
    ]);
    expect(prisma.group.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['g1', 'g2', 'gone'] } } }),
    );
  });

  it('a reported rating with its text, author, rated participant and event (#67)', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([
      report('r1', 'participant_rating', 'pr1'),
      report('r2', 'rating', 'ra1'),
      report('r3', 'rating', 'deleted'),
    ] as never);
    mockTargets(prisma);
    const person = (
      id: string,
      name: string,
      blockedAt: Date | null = null,
    ): Record<string, unknown> => ({
      id,
      name,
      deletedAt: null,
      blockedAt,
    });
    prisma.participantRating.findMany.mockResolvedValue([
      {
        id: 'pr1',
        stars: 1,
        comment: 'Nespolehlivý.',
        event: {
          id: 'e1',
          title: 'Volejbal',
          visibility: 'public',
          organizer: person('org', 'Petra'),
        },
        participation: { user: person('p1', 'Jakub') },
      },
    ] as never);
    prisma.rating.findMany.mockResolvedValue([
      {
        id: 'ra1',
        eventStars: 2,
        organizerStars: 1,
        comment: 'Podvodník.',
        user: person('p2', 'Spammer', new Date()),
        event: { id: 'e2', title: 'Deskovky' },
      },
    ] as never);
    prisma.report.count.mockResolvedValue(3);

    const { reports } = await repository.listOpen();

    expect(reports[0]).toMatchObject({
      targetLabel: 'Volejbal',
      rating: {
        stars: 1,
        organizerStars: null,
        comment: 'Nespolehlivý.',
        author: { id: 'org', name: 'Petra', isGone: false },
        participant: { id: 'p1', name: 'Jakub', isGone: false },
        isOnPublicProfile: true,
        event: { id: 'e1', title: 'Volejbal' },
      },
    });
    expect(reports[1]).toMatchObject({
      targetLabel: 'Deskovky',
      rating: {
        stars: 2,
        organizerStars: 1,
        author: { id: 'p2', isGone: true },
        participant: null,
        isOnPublicProfile: false,
      },
    });
    // deleted by the superadmin or with its event: gone
    expect(reports[2]).toMatchObject({ targetLabel: null, rating: null });
    expect(prisma.rating.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['ra1', 'deleted'] }, deletedAt: null },
      }),
    );
  });

  it('a reported rating as it was when reported, also once it is gone (#67)', async () => {
    const { prisma, repository } = setup();
    const reported = { stars: 5, organizerStars: null, comment: 'Super.' };
    prisma.report.findMany.mockResolvedValue([
      {
        ...report('r1', 'participant_rating', 'pr1'),
        targetSnapshot: reported,
      },
      {
        ...report('r2', 'participant_rating', 'deleted'),
        targetSnapshot: reported,
      },
      // reported before the snapshot was kept, or its author deleted their account
      { ...report('r3', 'participant_rating', 'pr1'), targetSnapshot: null },
    ] as never);
    mockTargets(prisma);
    const person = {
      id: 'p1',
      name: 'Jakub',
      deletedAt: null,
      blockedAt: null,
    };
    prisma.participantRating.findMany.mockResolvedValue([
      {
        id: 'pr1',
        stars: 1,
        comment: 'Upraveno po nahlášení.',
        event: { id: 'e1', title: 'Volejbal', organizer: person },
        participation: { user: person },
      },
    ] as never);
    prisma.report.count.mockResolvedValue(3);

    const { reports } = await repository.listOpen();

    expect(reports[0]).toMatchObject({
      reported,
      rating: { stars: 1, comment: 'Upraveno po nahlášení.' },
    });
    expect(reports[1]).toMatchObject({
      reported,
      rating: null,
      targetLabel: null,
    });
    expect(reports[2]).toMatchObject({ reported: null });
  });

  // review #605: only a public event's rating is on the participant's public profile
  it('a participant rating at a members-only or private event is not on the profile', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([
      report('r1', 'participant_rating', 'pr1'),
    ] as never);
    mockTargets(prisma);
    const person = {
      id: 'p1',
      name: 'Jakub',
      deletedAt: null,
      blockedAt: null,
    };
    prisma.participantRating.findMany.mockResolvedValue([
      {
        id: 'pr1',
        stars: 1,
        comment: null,
        event: {
          id: 'e1',
          title: 'Volejbal',
          visibility: 'members',
          organizer: person,
        },
        participation: { user: person },
      },
    ] as never);
    prisma.report.count.mockResolvedValue(1);

    const { reports } = await repository.listOpen();

    expect(reports[0]?.rating).toMatchObject({
      isOnPublicProfile: false,
      comment: null,
    });
  });

  // review #605: a deleted event's detail is 404 to the superadmin too and can't be put back
  it('a deleted event is gone, with no label to link', async () => {
    const { prisma, repository } = setup();
    prisma.report.findMany.mockResolvedValue([
      report('r1', 'event', 'deleted-event'),
    ] as never);
    mockTargets(prisma);
    prisma.report.count.mockResolvedValue(1);

    const { reports } = await repository.listOpen();

    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['deleted-event'] }, status: { not: 'deleted' } },
      }),
    );
    expect(reports[0]).toMatchObject({ targetLabel: null, rating: null });
  });

  describe('closing a report (#596)', () => {
    const open = { status: 'open', targetType: 'event', targetId: 'e1' };

    it('a dismissal is `rejected`, with who, when and why, under the report’s lock', async () => {
      const { prisma, repository } = setup();
      prisma.report.findUnique.mockResolvedValue(open as never);

      await expect(
        repository.resolve(
          'r1',
          'admin',
          { outcome: 'dismissed', note: 'Je to v pořádku.' },
          now,
        ),
      ).resolves.toBe('resolved');
      expect(prisma.$executeRaw).toHaveBeenCalled();
      expect(prisma.report.update).toHaveBeenCalledWith({
        where: { id: 'r1' },
        data: {
          status: 'rejected',
          resolvedAt: now,
          resolvedById: 'admin',
          resolutionNote: 'Je to v pořádku.',
        },
      });
    });

    it('an action is `resolved` once the target is deactivated', async () => {
      const { prisma, repository } = setup();
      prisma.report.findUnique.mockResolvedValue(open as never);
      mockTargets(prisma);
      prisma.event.findMany.mockResolvedValue([
        { id: 'e1', title: 'Deskovky', status: 'hidden' },
      ] as never);

      await expect(
        repository.resolve(
          'r1',
          'admin',
          { outcome: 'action_taken', note: 'Deaktivováno.' },
          now,
        ),
      ).resolves.toBe('resolved');
      expect(prisma.report.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'resolved',
            resolutionNote: 'Deaktivováno.',
          }),
        }),
      );
    });

    it('an action is also recorded when the target is gone (deleted)', async () => {
      const { prisma, repository } = setup();
      prisma.report.findUnique.mockResolvedValue(open as never);
      mockTargets(prisma);

      await expect(
        repository.resolve(
          'r1',
          'admin',
          { outcome: 'action_taken', note: 'Smazáno.' },
          now,
        ),
      ).resolves.toBe('resolved');
    });

    it('an action on a target nobody touched is refused, nothing is written', async () => {
      const { prisma, repository } = setup();
      prisma.report.findUnique.mockResolvedValue(open as never);
      mockTargets(prisma);
      prisma.event.findMany.mockResolvedValue([
        { id: 'e1', title: 'Deskovky', status: 'published' },
      ] as never);

      await expect(
        repository.resolve(
          'r1',
          'admin',
          { outcome: 'action_taken', note: 'Hotovo.' },
          now,
        ),
      ).resolves.toBe('no-action');
      expect(prisma.report.update).not.toHaveBeenCalled();
    });

    it('a closed report stays as it was; an unknown one is null', async () => {
      const { prisma, repository } = setup();
      const input = { outcome: 'dismissed', note: 'x' } as const;
      prisma.report.findUnique.mockResolvedValueOnce({
        ...open,
        status: 'resolved',
      } as never);
      await expect(repository.resolve('r1', 'admin', input, now)).resolves.toBe(
        'not-open',
      );
      prisma.report.findUnique.mockResolvedValueOnce(null);
      await expect(
        repository.resolve('nope', 'admin', input, now),
      ).resolves.toBeNull();
      expect(prisma.report.update).not.toHaveBeenCalled();
    });
  });
});
