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

  it('a group’s admin can’t report an event of the group, they manage it (#67)', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue({
      organizerUserId: 'org',
      visibility: 'public',
      groupId: 'g1',
    } as never);
    prisma.groupMember.findUnique.mockResolvedValue({
      status: 'active',
      role: 'admin',
    } as never);

    await expect(
      repository.create('u1', eventReport, decideReport),
    ).resolves.toEqual({ ok: false, refusal: 'OWN_EVENT' });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });
});

const groupReport: NewReport = {
  targetType: 'group',
  targetId: 'g1',
  reason: 'spam',
  note: null,
};

describe('ReportRepository.create — a group (#67)', () => {
  it('anyone signed in reports an active group, a member too', async () => {
    const { prisma, repository } = setup();
    prisma.group.findUnique.mockResolvedValue({ status: 'active' } as never);
    prisma.groupMember.findUnique.mockResolvedValue({
      status: 'active',
      role: 'member',
    } as never);

    await expect(
      repository.create('u1', groupReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ targetType: 'group', targetId: 'g1' }),
    });
  });

  it('its admin is refused, a deactivated group too, an unknown one is null', async () => {
    const { prisma, repository } = setup();
    prisma.group.findUnique.mockResolvedValueOnce({
      status: 'active',
    } as never);
    prisma.groupMember.findUnique.mockResolvedValueOnce({
      status: 'active',
      role: 'admin',
    } as never);
    await expect(
      repository.create('u1', groupReport, decideReport),
    ).resolves.toEqual({ ok: false, refusal: 'OWN_GROUP' });

    prisma.group.findUnique.mockResolvedValueOnce({
      status: 'inactive',
    } as never);
    prisma.groupMember.findUnique.mockResolvedValueOnce(null);
    await expect(
      repository.create('u1', groupReport, decideReport),
    ).resolves.toEqual({ ok: false, refusal: 'GROUP_INACTIVE' });

    prisma.group.findUnique.mockResolvedValueOnce(null);
    await expect(
      repository.create('u1', groupReport, decideReport),
    ).resolves.toBeNull();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('a pending request or a past admin role is no admin', async () => {
    const { prisma, repository } = setup();
    prisma.group.findUnique.mockResolvedValue({ status: 'active' } as never);
    prisma.groupMember.findUnique.mockResolvedValue({
      status: 'pending',
      role: 'admin',
    } as never);

    await expect(
      repository.create('u1', groupReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });
  });
});

const participantRatingReport: NewReport = {
  targetType: 'participant_rating',
  targetId: 'pr1',
  reason: 'inappropriate',
  note: null,
};
const participantRating = (
  overrides: {
    comment?: string | null;
    visibility?: string;
    participantId?: string;
    blockedAt?: Date | null;
  } = {},
): Record<string, unknown> => ({
  participantId: overrides.participantId ?? 'p1',
  stars: 2,
  comment:
    overrides.comment === undefined ? 'Nespolehlivý.' : overrides.comment,
  event: {
    organizerUserId: 'org',
    visibility: overrides.visibility ?? 'public',
  },
  participation: {
    user: { deletedAt: null, blockedAt: overrides.blockedAt ?? null },
  },
});

describe('ReportRepository.create — an organizer’s rating of a participant (#67)', () => {
  it('reports a rating from a public profile', async () => {
    const { prisma, repository } = setup();
    prisma.participantRating.findFirst.mockResolvedValue(
      participantRating() as never,
    );

    await expect(
      repository.create('u1', participantRatingReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });
    expect(prisma.participantRating.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pr1', deletedAt: null, event: { status: 'published' } },
      }),
    );
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        targetType: 'participant_rating',
        targetId: 'pr1',
        // its words as reported: the author may edit them for 14 days
        targetSnapshot: {
          stars: 2,
          organizerStars: null,
          comment: 'Nespolehlivý.',
        },
      }),
    });
  });

  it('a second report writes no new snapshot over the first one', async () => {
    const { prisma, repository } = setup();
    prisma.participantRating.findFirst.mockResolvedValue(
      participantRating({ comment: 'Upraveno.' }) as never,
    );
    prisma.report.findFirst.mockResolvedValue({ id: 'rep1' } as never);

    await expect(
      repository.create('u1', participantRatingReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'duplicate' });
    expect(prisma.report.create).not.toHaveBeenCalled();
    expect(prisma.report.update).not.toHaveBeenCalled();
  });

  it('the rated participant reports it from /profil, also from a members-only event', async () => {
    const { prisma, repository } = setup();
    prisma.participantRating.findFirst.mockResolvedValue(
      participantRating({
        visibility: 'members',
        participantId: 'u1',
      }) as never,
    );

    await expect(
      repository.create('u1', participantRatingReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });
  });

  it('is null to anyone else when the public profile doesn’t show it', async () => {
    const { prisma, repository } = setup();
    prisma.participantRating.findFirst.mockResolvedValueOnce(
      participantRating({ visibility: 'private' }) as never,
    );
    await expect(
      repository.create('u1', participantRatingReport, decideReport),
    ).resolves.toBeNull();

    prisma.participantRating.findFirst.mockResolvedValueOnce(
      participantRating({ blockedAt: new Date() }) as never,
    );
    await expect(
      repository.create('u1', participantRatingReport, decideReport),
    ).resolves.toBeNull();

    prisma.participantRating.findFirst.mockResolvedValueOnce(null);
    await expect(
      repository.create('u1', participantRatingReport, decideReport),
    ).resolves.toBeNull();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('its author is refused', async () => {
    const { prisma, repository } = setup();
    prisma.participantRating.findFirst.mockResolvedValueOnce(
      participantRating() as never,
    );
    await expect(
      repository.create('org', participantRatingReport, decideReport),
    ).resolves.toEqual({ ok: false, refusal: 'OWN_RATING' });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  // #67: a spiteful 1★ has no words, and is reported all the same
  it('stars without a comment are reported, kept with no comment', async () => {
    const { prisma, repository } = setup();
    prisma.participantRating.findFirst.mockResolvedValueOnce(
      participantRating({ comment: '  ' }) as never,
    );
    await expect(
      repository.create('u1', participantRatingReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        targetSnapshot: { stars: 2, organizerStars: null, comment: null },
      }),
    });
  });
});

const ratingReport: NewReport = {
  targetType: 'rating',
  targetId: 'r1',
  reason: 'inappropriate',
  note: null,
};
const eventRating = (
  groupId: string | null = null,
): Record<string, unknown> => ({
  userId: 'p1',
  eventStars: 1,
  organizerStars: 2,
  comment: 'Organizátor je podvodník.',
  event: { organizerUserId: 'org', groupId },
});

describe('ReportRepository.create — a participant’s rating of an event (#67)', () => {
  it('the organizer reports a rating of their event', async () => {
    const { prisma, repository } = setup();
    prisma.rating.findFirst.mockResolvedValue(eventRating() as never);

    await expect(
      repository.create('org', ratingReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });
    expect(prisma.rating.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'r1', deletedAt: null, event: { status: 'published' } },
      }),
    );
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        targetType: 'rating',
        targetSnapshot: {
          stars: 1,
          organizerStars: 2,
          comment: 'Organizátor je podvodník.',
        },
      }),
    });
  });

  it('a group’s admin reports one at the group’s event, anyone else gets null', async () => {
    const { prisma, repository } = setup();
    prisma.rating.findFirst.mockResolvedValue(eventRating('g1') as never);
    prisma.groupMember.findUnique.mockResolvedValueOnce({
      status: 'active',
      role: 'admin',
    } as never);
    await expect(
      repository.create('u1', ratingReport, decideReport),
    ).resolves.toEqual({ ok: true, outcome: 'created' });

    prisma.groupMember.findUnique.mockResolvedValueOnce({
      status: 'active',
      role: 'member',
    } as never);
    await expect(
      repository.create('u2', ratingReport, decideReport),
    ).resolves.toBeNull();
  });

  it('its author is refused', async () => {
    const { prisma, repository } = setup();
    prisma.rating.findFirst.mockResolvedValue(eventRating() as never);

    await expect(
      repository.create('p1', ratingReport, decideReport),
    ).resolves.toEqual({ ok: false, refusal: 'OWN_RATING' });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });
});
