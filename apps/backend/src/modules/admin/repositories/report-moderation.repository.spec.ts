import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import {
  ReportModerationRepository,
  type QueueParams,
} from './report-moderation.repository';

const now = new Date('2026-11-29T20:00:00.000Z');
const created = new Date('2026-11-29T10:00:00.000Z');

const mockTargets = (
  prisma: ReturnType<typeof mockDeep<PrismaService>>,
): void => {
  prisma.event.findMany.mockResolvedValue([] as never);
  prisma.user.findMany.mockResolvedValue([] as never);
  prisma.group.findMany.mockResolvedValue([] as never);
  prisma.rating.findMany.mockResolvedValue([] as never);
  prisma.participantRating.findMany.mockResolvedValue([] as never);
  prisma.groupMember.findMany.mockResolvedValue([] as never);
  prisma.moderationAction.findMany.mockResolvedValue([] as never);
};

type Row = Record<string, unknown> & { targetType: string; targetId: string };

const report = (id: string, targetType: string, targetId: string): Row => ({
  id,
  targetType,
  targetId,
  reason: 'inappropriate',
  comment: null,
  targetSnapshot: null,
  createdAt: created,
  resolvedAt: null,
  resolutionNote: null,
  reporter: { id: 'u1', name: 'Eva' },
  resolvedBy: null,
});

const person = (
  id: string,
  name: string,
  blockedAt: Date | null = null,
): Record<string, unknown> => ({
  id,
  name,
  role: 'user',
  deletedAt: null,
  blockedAt,
});

/**
 * The queue's reports: the page's targets are those of the rows, in their order (the database
 * groups and orders them); every row is open unless the test says otherwise.
 */
const mockQueue = (
  prisma: ReturnType<typeof mockDeep<PrismaService>>,
  rows: Row[],
  open: Row[] = rows,
): void => {
  const groups = (list: Row[]): Record<string, unknown>[] => {
    const keys = [...new Set(list.map((r) => `${r.targetType}|${r.targetId}`))];
    return keys.map((key) => {
      const [targetType, targetId] = key.split('|');
      const of = list.filter(
        (r) => r.targetType === targetType && r.targetId === targetId,
      );
      return {
        targetType,
        targetId,
        _count: { _all: of.length },
        _min: { createdAt: created },
      };
    });
  };
  (prisma.report.groupBy as unknown as jest.Mock).mockImplementation(((args: {
    by: string[];
    where?: { status?: string };
    _count?: unknown;
  }) => {
    if (args.by.includes('status'))
      return Promise.resolve([
        { status: 'open', _count: { _all: open.length } },
      ]);
    if (args._count) return Promise.resolve(groups(open));
    return Promise.resolve(groups(rows));
  }) as never);
  prisma.report.findMany.mockResolvedValue(rows as never);
  mockTargets(prisma);
};

const OPEN: QueueParams = {
  status: 'open',
  type: 'all',
  sort: 'oldest',
  page: 1,
};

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

describe('ReportModerationRepository.listTargets (#71)', () => {
  it('one row per target with all its reports, the reasons counted, oldest first', async () => {
    const { prisma, repository } = setup();
    mockQueue(prisma, [
      { ...report('r1', 'event', 'e1'), reason: 'spam', comment: 'Letáky.' },
      { ...report('r2', 'event', 'e1'), reason: 'spam' },
      { ...report('r3', 'event', 'e1'), reason: 'other' },
    ]);
    prisma.event.findMany.mockImplementation(((args: {
      select: Record<string, unknown>;
    }) =>
      Promise.resolve(
        'title' in args.select
          ? [
              {
                id: 'e1',
                title: 'Zaručený výdělek',
                status: 'published',
                startsAt: created,
                maxParticipants: 20,
                offAppCount: 1,
                locality: { name: 'Praha 7' },
                organizer: person('org', 'Marek'),
                _count: { participations: 2 },
              },
            ]
          : [],
      )) as never);

    const queue = await repository.listTargets(OPEN);

    expect(queue).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 20,
      counts: { open: 3, resolved: 0, rejected: 0 },
      open: { reports: 3, targets: 1, oldestAt: created },
    });
    expect(queue.targets).toEqual([
      expect.objectContaining({
        targetType: 'event',
        targetId: 'e1',
        targetLabel: 'Zaručený výdělek',
        count: 3,
        reasons: [
          { reason: 'spam', count: 2 },
          { reason: 'other', count: 1 },
        ],
        oldestAt: created,
        closed: null,
        context: {
          kind: 'event',
          startsAt: created,
          locality: 'Praha 7',
          approvedCount: 3,
          maxParticipants: 20,
          status: 'published',
        },
        responsible: {
          id: 'org',
          name: 'Marek',
          isGone: false,
          role: 'organizer',
          isAdmin: false,
        },
        otherOpen: 0,
        earlier: null,
      }),
    ]);
    expect(queue.targets[0]?.reports[0]).toEqual({
      id: 'r1',
      reason: 'spam',
      note: 'Letáky.',
      createdAt: created,
      reporter: { id: 'u1', name: 'Eva' },
      reported: null,
    });
  });

  it('asks the database for the chips, the order and the page', async () => {
    const { prisma, repository } = setup();
    mockQueue(prisma, []);

    await repository.listTargets({
      status: 'rejected',
      type: 'rating',
      sort: 'most',
      page: 3,
    });

    expect(prisma.report.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'rejected',
          targetType: { in: ['rating', 'participant_rating'] },
        },
        skip: 40,
        take: 20,
        orderBy: expect.arrayContaining([{ _count: { id: 'desc' } }]),
      }),
    );
  });

  it('counts the organizer’s other open reports: their profile and the groups they run', async () => {
    const { prisma, repository } = setup();
    const e1 = report('r1', 'event', 'e1');
    mockQueue(
      prisma,
      [e1],
      [e1, report('r2', 'group', 'g1'), report('r3', 'user', 'org')],
    );
    prisma.event.findMany.mockImplementation(((args: {
      select: Record<string, unknown>;
    }) =>
      Promise.resolve(
        'title' in args.select
          ? [
              {
                id: 'e1',
                title: 'Volejbal',
                status: 'published',
                startsAt: created,
                maxParticipants: null,
                offAppCount: 0,
                locality: { name: 'Praha 7' },
                organizer: person('org', 'Marek'),
                _count: { participations: 0 },
              },
            ]
          : [{ id: 'e1', organizerUserId: 'org' }],
      )) as never);
    prisma.groupMember.findMany.mockResolvedValue([
      { groupId: 'g1', userId: 'org' },
    ] as never);

    const { targets } = await repository.listTargets(OPEN);

    // the event itself doesn't count
    expect(targets[0]?.otherOpen).toBe(2);
  });

  it('the latest intervention on the target, else a block of its organizer („Dřív“)', async () => {
    const { prisma, repository } = setup();
    mockQueue(prisma, [report('r1', 'group', 'g1')]);
    prisma.group.findMany.mockResolvedValue([
      {
        id: 'g1',
        name: 'Běžci investoři',
        status: 'active',
        members: [{ user: person('adm', 'Marek') }],
        _count: { members: 5 },
      },
    ] as never);
    prisma.moderationAction.findMany.mockResolvedValue([
      {
        type: 'block_user',
        targetType: 'user',
        targetId: 'adm',
        createdAt: created,
        revertedAt: now,
      },
    ] as never);

    const { targets } = await repository.listTargets(OPEN);

    expect(targets[0]).toMatchObject({
      context: { kind: 'group', members: 5 },
      responsible: { id: 'adm', role: 'admin' },
      earlier: {
        type: 'block_user',
        at: created,
        revertedAt: now,
        isOnPerson: true,
      },
    });
  });

  it('Vyřízená says when, by whom and why the decision closed them (#596)', async () => {
    const { prisma, repository } = setup();
    const admin = { id: 'a1', name: 'Správce' };
    mockQueue(
      prisma,
      [
        {
          ...report('r1', 'user', 'u9'),
          resolvedAt: created,
          resolvedBy: admin,
        },
        {
          ...report('r2', 'user', 'u9'),
          resolvedAt: now,
          resolvedBy: admin,
          resolutionNote: 'Spam v profilu',
        },
      ],
      [],
    );

    const { targets, open } = await repository.listTargets({
      ...OPEN,
      status: 'resolved',
    });

    expect(targets[0]?.closed).toEqual({
      at: now,
      by: admin,
      note: 'Spam v profilu',
    });
    expect(open).toEqual({ reports: 0, targets: 0, oldestAt: null });
  });
});

describe('ReportModerationRepository: what became of the target (#542, #67)', () => {
  // review #545: a blocked user's profile is „nenalezeno“, the queue says so instead of a link
  it('marks a reported user the superadmin blocked', async () => {
    const { prisma, repository } = setup();
    const created = new Date('2026-11-29T10:00:00.000Z');
    mockQueue(prisma, [
      {
        id: 'r1',
        targetType: 'user',
        targetId: 'u9',
        reason: 'spam',
        comment: null,
        createdAt: created,
        reporter: { id: 'u1', name: 'Eva' },
      },
    ]);
    prisma.user.findMany.mockResolvedValue([
      { id: 'u9', name: 'Spammer', blockedAt: created, deletedAt: null },
    ] as never);

    const { targets: reports } = await repository.listTargets(OPEN);

    expect(reports[0]).toMatchObject({
      targetLabel: 'Spammer',
      targetState: 'blocked',
    });
  });

  // review #545: a deleted account stays as „Smazaný uživatel“, its profile is „nenalezeno“
  it('a deleted account is gone, not a link to „Smazaný uživatel“', async () => {
    const { prisma, repository } = setup();
    mockQueue(prisma, [report('r1', 'user', 'u9')]);
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u9',
        name: 'Smazaný uživatel',
        blockedAt: null,
        deletedAt: new Date(),
      },
    ] as never);

    const { targets: reports } = await repository.listTargets(OPEN);

    expect(reports[0]).toMatchObject({ targetLabel: null, rating: null });
  });

  it('a reported group with its name; a deactivated one says so (#67)', async () => {
    const { prisma, repository } = setup();
    mockQueue(prisma, [
      report('r1', 'group', 'g1'),
      report('r2', 'group', 'g2'),
      report('r3', 'group', 'gone'),
    ]);
    prisma.group.findMany.mockResolvedValue([
      {
        id: 'g1',
        name: 'Deskovky Nusle',
        status: 'active',
        members: [],
        _count: { members: 3 },
      },
      {
        id: 'g2',
        name: 'Nohejbal',
        status: 'inactive',
        members: [],
        _count: { members: 0 },
      },
    ] as never);

    const { targets: reports } = await repository.listTargets(OPEN);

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
    mockQueue(prisma, [
      report('r1', 'participant_rating', 'pr1'),
      report('r2', 'rating', 'ra1'),
      report('r3', 'rating', 'deleted'),
    ]);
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

    const { targets: reports } = await repository.listTargets(OPEN);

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
    mockQueue(prisma, [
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
    ]);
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

    const { targets: reports } = await repository.listTargets(OPEN);

    // pr1's two reports in one row, each with its own snapshot
    expect(reports[0]).toMatchObject({
      rating: { stars: 1, comment: 'Upraveno po nahlášení.' },
    });
    expect(reports[0]?.reports.map((r) => r.reported)).toEqual([
      reported,
      null,
    ]);
    expect(reports[1]).toMatchObject({ rating: null, targetLabel: null });
    expect(reports[1]?.reports[0]?.reported).toEqual(reported);
  });

  // review #605: only a public event's rating is on the participant's public profile
  it('a participant rating at a members-only or private event is not on the profile', async () => {
    const { prisma, repository } = setup();
    mockQueue(prisma, [report('r1', 'participant_rating', 'pr1')]);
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

    const { targets: reports } = await repository.listTargets(OPEN);

    expect(reports[0]?.rating).toMatchObject({
      isOnPublicProfile: false,
      comment: null,
    });
  });

  // review #605: a deleted event's detail is 404 to the superadmin too and can't be put back
  it('a deleted event is gone, with no label to link', async () => {
    const { prisma, repository } = setup();
    mockQueue(prisma, [report('r1', 'event', 'deleted-event')]);

    const { targets: reports } = await repository.listTargets(OPEN);

    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['deleted-event'] }, status: { not: 'deleted' } },
      }),
    );
    expect(reports[0]).toMatchObject({ targetLabel: null, rating: null });
  });
});

describe('ReportModerationRepository.dismiss (#71)', () => {
  it('rejects every open report of each target, by whom, when and why (#596), and writes it to the history (#71)', async () => {
    const { prisma, repository } = setup();
    prisma.report.updateMany
      .mockResolvedValueOnce({ count: 3 })
      .mockResolvedValueOnce({ count: 1 });

    await expect(
      repository.dismiss(
        [
          { targetType: 'event', targetId: 'e1' },
          { targetType: 'rating', targetId: 'r1' },
        ],
        'Nic urážlivého',
        'admin1',
        now,
      ),
    ).resolves.toBe(4);
    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: { status: 'open', OR: [{ targetType: 'event', targetId: 'e1' }] },
      data: {
        status: 'rejected',
        resolvedAt: now,
        resolvedById: 'admin1',
        resolutionNote: 'Nic urážlivého',
      },
    });
    expect(prisma.moderationAction.create).toHaveBeenCalledWith({
      data: {
        type: 'dismiss_reports',
        targetType: 'event',
        targetId: 'e1',
        reason: 'Nic urážlivého',
        adminId: 'admin1',
        reportCount: 3,
      },
    });
    expect(prisma.moderationAction.create).toHaveBeenCalledTimes(2);
  });

  it('a target with nothing open leaves no row in the history', async () => {
    const { prisma, repository } = setup();
    prisma.report.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      repository.dismiss(
        [{ targetType: 'user', targetId: 'u1' }],
        null,
        'admin1',
        now,
      ),
    ).resolves.toBe(0);
    expect(prisma.moderationAction.create).not.toHaveBeenCalled();
  });
});
