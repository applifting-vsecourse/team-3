import { PrismaService } from '@/core/prisma/prisma.service';
import { MY_EVENTS_TABS, type MyEvent } from '@/modules/event/domain/event';
import {
  eventNotOverWhere,
  eventOverWhere,
} from '@/modules/event/domain/event-over';
import { decideUpdate } from '@/modules/event/domain/event-update';
import {
  decideJoin,
  decideRequests,
} from '@/modules/event/domain/participation';
import { decideWaitlist } from '@/modules/event/domain/waitlist';
import { Config } from '@/shared/config/config.service';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { EventRepository } from './event.repository';
import { buildNextEventsWhere } from './next-events-where';
import { buildPublicEventsWhere } from './public-events-where';

// PREMIUM_ENABLED (#354); off is tested in „topping switched off“
const premiumOn = { premiumEnabled: true } as Config;
const premiumOff = { premiumEnabled: false } as Config;

/** When the change happens; whether the freed place is given is tested at `assignFreedPlaces`. */
const assignNow = new Date('2026-10-20T08:00:00.000Z');

describe('EventRepository', () => {
  describe('findGroupStanding', () => {
    it.each([
      ['admin', 'active', 'admin'],
      ['member', 'active', 'member'],
      ['admin', 'pending', null],
      ['member', 'pending', null],
      // #63: they see none of the group's events
      ['member', 'blocked', 'blocked'],
    ] as const)('an %s with status %s → %s', async (role, status, expected) => {
      const prisma = mockDeep<PrismaService>();
      prisma.groupMember.findUnique.mockResolvedValue({
        role,
        status,
      } as never);

      await expect(
        new EventRepository(prisma, premiumOn).findGroupStanding('g1', 'u1'),
      ).resolves.toBe(expected);
      expect(prisma.groupMember.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { groupId_userId: { groupId: 'g1', userId: 'u1' } },
        }),
      );
    });

    it('not a member at all → null', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.groupMember.findUnique.mockResolvedValue(null);

      await expect(
        new EventRepository(prisma, premiumOn).findGroupStanding('g1', 'u1'),
      ).resolves.toBeNull();
    });
  });

  describe('isAdmin (#308)', () => {
    const confirmed = new Date('2026-11-01T10:00:00.000Z');

    it.each([
      [
        'an admin',
        { role: 'admin', blockedAt: null, ageConfirmedAt: confirmed },
        true,
      ],
      [
        'a regular user',
        { role: 'user', blockedAt: null, ageConfirmedAt: confirmed },
        false,
      ],
      // review #380: the same rule as AdminGuard
      [
        'a blocked admin',
        { role: 'admin', blockedAt: new Date(), ageConfirmedAt: confirmed },
        false,
      ],
      [
        'an admin without the age confirmed',
        { role: 'admin', blockedAt: null, ageConfirmedAt: null },
        false,
      ],
      ['nobody', null, false],
    ] as const)('%s → %s', async (_who, user, expected) => {
      const prisma = mockDeep<PrismaService>();
      prisma.user.findUnique.mockResolvedValue(user as never);

      await expect(
        new EventRepository(prisma, premiumOn).isAdmin('u1'),
      ).resolves.toBe(expected);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'u1' },
        select: { role: true, blockedAt: true, ageConfirmedAt: true },
      });
    });
  });

  describe('findHideReason (#308, review #380)', () => {
    it("reads the reason of the event's latest deactivation that is not reverted", async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.moderationAction.findFirst.mockResolvedValue({
        reason: 'Podvod',
      } as never);

      await expect(
        new EventRepository(prisma, premiumOn).findHideReason('e1'),
      ).resolves.toBe('Podvod');
      expect(prisma.moderationAction.findFirst).toHaveBeenCalledWith({
        where: {
          type: 'hide_event',
          targetType: 'event',
          targetId: 'e1',
          revertedAt: null,
        },
        orderBy: { createdAt: 'desc' },
        select: { reason: true },
      });
    });

    it('null without one', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.moderationAction.findFirst.mockResolvedValue(null);

      await expect(
        new EventRepository(prisma, premiumOn).findHideReason('e1'),
      ).resolves.toBeNull();
    });
  });

  describe('findApprovedParticipants', () => {
    it('asks only for approved participations and returns just the id and the names (#346)', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.participation.findMany.mockResolvedValue([
        { user: { id: 'u2', name: 'Jana', nickname: 'Jana' } },
      ] as never);

      await expect(
        new EventRepository(prisma, premiumOn).findApprovedParticipants('e1'),
      ).resolves.toEqual([{ id: 'u2', name: 'Jana', nickname: 'Jana' }]);
      expect(prisma.participation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { eventId: 'e1', status: 'approved' },
          select: {
            user: { select: { id: true, name: true, nickname: true } },
          },
        }),
      );
    });
  });
});

describe('EventRepository.findNextEventCandidates (#548)', () => {
  it('one query with the where of buildNextEventsWhere, soonest first, bounded', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([]);
    const now = new Date('2026-11-29T08:00:00.000Z');
    const sources = [
      { id: 'p1', activityId: 'a1', organizerId: 'u-org', groupId: null },
      { id: 'p2', activityId: 'a1', organizerId: 'u-adm', groupId: 'g1' },
    ];

    await new EventRepository(prisma, premiumOn).findNextEventCandidates({
      sources,
      viewerId: 'u1',
      now,
      limit: 50,
    });

    expect(prisma.event.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: buildNextEventsWhere(sources, 'u1', now),
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        take: 50,
      }),
    );
  });
});

describe('EventRepository.countInterest', () => {
  const now = new Date('2026-10-26T08:00:00.000Z');

  it('counts places and waiting requests of the visible events in the database, per event', async () => {
    const prisma = mockDeep<PrismaService>();
    // groupBy's generic overloads are too deep for jest-mock-extended's types
    const groupBy = prisma.participation.groupBy as unknown as jest.Mock;
    groupBy.mockResolvedValue([
      { eventId: 'e1', _count: { _all: 7 } },
      { eventId: 'e2', _count: { _all: 2 } },
    ]);
    const filters = { localityId: 'l-praha' };

    const interest = await new EventRepository(prisma, premiumOn).countInterest(
      filters,
      now,
    );

    expect(interest).toEqual(
      new Map([
        ['e1', 7],
        ['e2', 2],
      ]),
    );
    // one grouped query, not one per event; withdrawn, rejected and removed
    // don't count, and only events the public list may show
    expect(groupBy).toHaveBeenCalledTimes(1);
    expect(groupBy).toHaveBeenCalledWith({
      by: ['eventId'],
      where: {
        status: { in: ['approved', 'pending'] },
        event: buildPublicEventsWhere(filters, now),
      },
      _count: { _all: true },
    });
  });
});

describe('EventRepository.cancelEvent', () => {
  const now = new Date('2026-10-24T08:00:00.000Z');
  const setup = (count: number): ReturnType<typeof mockDeep<PrismaService>> => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.updateManyAndReturn.mockResolvedValue(
      (count === 1 ? [{ id: 'e1' }] : []) as never,
    );
    prisma.topping.updateMany.mockResolvedValue({ count: 1 });
    prisma.eventPromotion.updateMany.mockResolvedValue({ count: 1 });
    return prisma;
  };

  it('writes only an event that is still published and ahead, so two cancels write once', async () => {
    const prisma = setup(0);

    await expect(
      new EventRepository(prisma, premiumOn).cancelEvent('e1', 'Důvod', now),
    ).resolves.toBe(false);
    expect(prisma.event.updateManyAndReturn).toHaveBeenCalledWith({
      where: { id: 'e1', status: 'published', startsAt: { gt: now } },
      data: {
        status: 'cancelled',
        cancelReason: 'Důvod',
        cancelledAt: now,
        promotedUntil: null,
      },
      select: { id: true },
    });
    // nothing cancelled, nothing given back
    expect(prisma.topping.updateMany).not.toHaveBeenCalled();
    expect(prisma.eventPromotion.updateMany).not.toHaveBeenCalled();
  });

  it('ends the promotion and gives the running one back in the same transaction (#104)', async () => {
    const prisma = setup(1);

    await expect(
      new EventRepository(prisma, premiumOn).cancelEvent('e1', 'Důvod', now),
    ).resolves.toBe(true);
    expect(prisma.eventPromotion.updateMany).toHaveBeenCalledWith({
      where: { eventId: { in: ['e1'] }, refundedAt: null, endsAt: { gt: now } },
      data: { refundedAt: now },
    });
  });

  it('ends the topping and gives the running one back in the same transaction (#69)', async () => {
    const prisma = setup(1);

    await expect(
      new EventRepository(prisma, premiumOn).cancelEvent('e1', 'Důvod', now),
    ).resolves.toBe(true);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.topping.updateMany).toHaveBeenCalledWith({
      where: { eventId: { in: ['e1'] }, refundedAt: null, endsAt: { gt: now } },
      data: { refundedAt: now },
    });
  });
});

describe('EventRepository.createEvent (review #264)', () => {
  const setup = (): { prisma: ReturnType<typeof mockDeep<PrismaService>> } => {
    const prisma = mockDeep<PrismaService>();
    // the transaction client is the same mock
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.create.mockResolvedValue({ id: 'e-new' } as never);
    return { prisma };
  };
  const now = new Date('2026-11-15T10:00:00.000Z');
  const event = {
    title: 'Florbal',
    description: null,
    activityId: 'a-florbal',
    localityId: 'l-praha-9',
    lat: 50.11,
    lng: 14.5,
    address: 'Hala',
    startsAt: new Date('2026-11-20T18:00:00.000Z'),
    endsAt: null,
    minParticipants: 4,
    maxParticipants: 10,
    offAppCount: 0,
    approvalMode: 'open' as const,
    emailOnJoin: false,
    visibility: 'public' as const,
    priceCzk: null,
    level: null,
    whatToBring: null,
  };

  it("a group's event: locks the group, checks it is active, then writes", async () => {
    const { prisma } = setup();
    prisma.group.findUnique.mockResolvedValue({ status: 'active' } as never);

    await expect(
      new EventRepository(prisma, premiumOn).createEvent(
        { ...event, groupId: 'g1' },
        'u1',
        now,
      ),
    ).resolves.toEqual({ ok: true, id: 'e-new' });

    const lockAt = prisma.$executeRaw.mock.invocationCallOrder[0]!;
    const readAt = prisma.group.findUnique.mock.invocationCallOrder[0]!;
    expect(lockAt).toBeLessThan(readAt);
    expect(prisma.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ groupId: 'g1', organizerUserId: 'u1' }),
      }),
    );
  });

  it('a group deactivated meanwhile: nothing is written', async () => {
    const { prisma } = setup();
    prisma.group.findUnique.mockResolvedValue({ status: 'inactive' } as never);

    await expect(
      new EventRepository(prisma, premiumOn).createEvent(
        { ...event, groupId: 'g1' },
        'u1',
        now,
      ),
    ).resolves.toEqual({ ok: false, refusal: 'GROUP_INACTIVE' });
    expect(prisma.event.create).not.toHaveBeenCalled();
  });

  it('writes the practical facts as given, an unknown price as null (#543)', async () => {
    const { prisma } = setup();

    await new EventRepository(prisma, premiumOn).createEvent(
      {
        ...event,
        groupId: null,
        priceCzk: 0,
        level: 'intermediate',
        whatToBring: 'Sálová obuv',
      },
      'u1',
      now,
    );
    await new EventRepository(prisma, premiumOn).createEvent(
      {
        ...event,
        groupId: null,
        priceCzk: null,
        level: null,
        whatToBring: null,
      },
      'u1',
      now,
    );

    expect(prisma.event.create.mock.calls.map(([arg]) => arg.data)).toEqual([
      expect.objectContaining({
        priceCzk: 0,
        level: 'intermediate',
        whatToBring: 'Sálová obuv',
      }),
      expect.objectContaining({
        priceCzk: null,
        level: null,
        whatToBring: null,
      }),
    ]);
  });

  it("a person's own event locks nothing", async () => {
    const { prisma } = setup();

    await expect(
      new EventRepository(prisma, premiumOn).createEvent(
        { ...event, groupId: null },
        'u1',
        now,
      ),
    ).resolves.toEqual({ ok: true, id: 'e-new' });
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });

  describe('members-only (Plus, or one of the free ones)', () => {
    const membersOnly = {
      ...event,
      groupId: 'g1',
      visibility: 'members' as const,
    };
    const active = (claimed: number): ReturnType<typeof setup> => {
      const context = setup();
      context.prisma.group.findUnique.mockResolvedValue({
        status: 'active',
      } as never);
      context.prisma.subscription.findUnique.mockResolvedValue(null);
      context.prisma.user.updateMany.mockResolvedValue({ count: claimed });
      return context;
    };

    it('locks the organizer before the group like account deletion (ADR 0002)', async () => {
      const { prisma } = active(1);
      await new EventRepository(prisma, premiumOn).createEvent(
        membersOnly,
        'u1',
        now,
      );

      const locks = prisma.$executeRaw.mock.calls.map(([strings, id]) => [
        (strings as unknown as readonly string[]).join('?'),
        id,
      ]);
      expect(locks).toEqual([
        ['SELECT 1 FROM "user" WHERE "id" = ? FOR NO KEY UPDATE', 'u1'],
        ['SELECT 1 FROM "group" WHERE "id" = ? FOR UPDATE', 'g1'],
      ]);
      const groupLock = prisma.$executeRaw.mock.invocationCallOrder[1]!;
      const checkedAt = prisma.group.findUnique.mock.invocationCallOrder[0]!;
      const countedAt = prisma.user.updateMany.mock.invocationCallOrder[0]!;
      expect(groupLock).toBeLessThan(checkedAt);
      expect(checkedAt).toBeLessThan(countedAt);
    });

    it('without Plus counts it on the account in the same transaction, before the write', async () => {
      const { prisma } = active(1);

      await expect(
        new EventRepository(prisma, premiumOn).createEvent(
          membersOnly,
          'u1',
          now,
        ),
      ).resolves.toEqual({ ok: true, id: 'e-new' });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
      const countedAt = prisma.user.updateMany.mock.invocationCallOrder[0]!;
      const writtenAt = prisma.event.create.mock.invocationCallOrder[0]!;
      expect(countedAt).toBeLessThan(writtenAt);
    });

    it('Plus expired while the form was open: nothing is spent or published until confirmed', async () => {
      const { prisma } = active(1);
      prisma.subscription.findUnique.mockResolvedValue({
        validUntil: now,
      } as never);
      const repository = new EventRepository(prisma, premiumOn);

      await expect(
        repository.createEvent(membersOnly, 'u1', now, true),
      ).resolves.toEqual({
        ok: false,
        refusal: 'CREDIT_SOURCE_CHANGED',
      });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.event.create).not.toHaveBeenCalled();

      await expect(
        repository.createEvent(membersOnly, 'u1', now),
      ).resolves.toEqual({
        ok: true,
        id: 'e-new',
      });
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.event.create).toHaveBeenCalledTimes(1);
    });

    it('when Plus still runs the guarded default takes no free event', async () => {
      const { prisma } = active(1);
      prisma.subscription.findUnique.mockResolvedValue({
        validUntil: new Date(now.getTime() + 60_000),
      } as never);

      await expect(
        new EventRepository(prisma, premiumOn).createEvent(
          membersOnly,
          'u1',
          now,
          true,
        ),
      ).resolves.toEqual({ ok: true, id: 'e-new' });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('the free ones used up: PLUS_REQUIRED, nothing written', async () => {
      const { prisma } = active(0);

      await expect(
        new EventRepository(prisma, premiumOn).createEvent(
          membersOnly,
          'u1',
          now,
        ),
      ).resolves.toEqual({ ok: false, refusal: 'PLUS_REQUIRED' });
      expect(prisma.event.create).not.toHaveBeenCalled();
    });

    it('a deactivated group uses up nothing', async () => {
      const { prisma } = active(1);
      prisma.group.findUnique.mockResolvedValue({
        status: 'inactive',
      } as never);

      await new EventRepository(prisma, premiumOn).createEvent(
        membersOnly,
        'u1',
        now,
      );
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('a public event of the group counts nothing', async () => {
      const { prisma } = active(0);

      await expect(
        new EventRepository(prisma, premiumOn).createEvent(
          { ...membersOnly, visibility: 'public' },
          'u1',
          now,
        ),
      ).resolves.toEqual({ ok: true, id: 'e-new' });
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('with the paid plan off there is no limit and nothing is counted', async () => {
      const { prisma } = active(0);

      await expect(
        new EventRepository(prisma, premiumOff).createEvent(
          membersOnly,
          'u1',
          now,
        ),
      ).resolves.toEqual({ ok: true, id: 'e-new' });
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });
  });
});

describe('EventRepository.join', () => {
  const setup = (
    approvedCount: number,
  ): { prisma: ReturnType<typeof mockDeep<PrismaService>> } => {
    const prisma = mockDeep<PrismaService>();
    // the transaction client is the same mock
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.findUnique.mockResolvedValue({
      status: 'published',
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
      approvalMode: 'open',
      maxParticipants: 6,
      offAppCount: 0,
      organizerUserId: 'u1',
    } as never);
    prisma.participation.findUnique.mockResolvedValue(null);
    prisma.participation.count.mockResolvedValue(approvedCount);
    return { prisma };
  };

  it('locks the event row before it counts the places, then writes the decision', async () => {
    const { prisma } = setup(2);
    const decide = jest.fn().mockReturnValue({ ok: true, status: 'approved' });

    await new EventRepository(prisma, premiumOn).join('e1', 'u9', null, decide);

    const lockAt = prisma.$executeRaw.mock.invocationCallOrder[0]!;
    const countAt = prisma.participation.count.mock.invocationCallOrder[0]!;
    expect(lockAt).toBeLessThan(countAt);
    expect(decide).toHaveBeenCalledWith(
      expect.objectContaining({ approvedCount: 2, isOrganizer: false }),
    );
    expect(prisma.participation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { eventId_userId: { eventId: 'e1', userId: 'u9' } },
        create: expect.objectContaining({ status: 'approved' }),
      }),
    );
  });

  describe('a members-only event (#266)', () => {
    const membersOnly = (
      prisma: ReturnType<typeof mockDeep<PrismaService>>,
      membership: { status: string }[],
      organizerUserId = 'u1',
    ): void => {
      prisma.event.findUnique.mockResolvedValueOnce({
        visibility: 'members',
        groupId: 'g1',
        organizerUserId,
      } as never);
      prisma.$queryRaw.mockResolvedValue(membership as never);
    };

    it('locks the membership before the event, in the order leaving the group takes them', async () => {
      const { prisma } = setup(2);
      membersOnly(prisma, [{ status: 'active' }]);
      const decide = jest
        .fn()
        .mockReturnValue({ ok: true, status: 'approved' });

      await new EventRepository(prisma, premiumOn).join(
        'e1',
        'u9',
        null,
        decide,
      );

      const membershipAt = prisma.$queryRaw.mock.invocationCallOrder[0]!;
      const eventLockAt = prisma.$executeRaw.mock.invocationCallOrder[0]!;
      expect(membershipAt).toBeLessThan(eventLockAt);
      expect(decide).toHaveBeenCalledWith(
        expect.objectContaining({ isOutsideGroup: false }),
      );
      expect(prisma.participation.upsert).toHaveBeenCalled();
    });

    it.each([
      ['left meanwhile: no row', []],
      ['a request still waiting', [{ status: 'pending' }]],
      ['blocked', [{ status: 'blocked' }]],
    ])(
      '%s – outside the group, so the real rules refuse and nothing is written',
      async (_case, membership) => {
        const { prisma } = setup(2);
        membersOnly(prisma, membership);

        await expect(
          new EventRepository(prisma, premiumOn).join(
            'e1',
            'u9',
            null,
            (state) => decideJoin(state, new Date('2026-10-24T08:00:00.000Z')),
          ),
        ).resolves.toEqual({ ok: false, refusal: 'MEMBERS_ONLY' });
        expect(prisma.participation.upsert).not.toHaveBeenCalled();
      },
    );

    it('a public event of a group that blocked the user is refused too, under the same lock (#63)', async () => {
      const { prisma } = setup(2);
      prisma.event.findUnique.mockResolvedValueOnce({
        visibility: 'public',
        groupId: 'g1',
        organizerUserId: 'u-org',
      } as never);
      prisma.$queryRaw.mockResolvedValue([{ status: 'blocked' }] as never);

      await expect(
        new EventRepository(prisma, premiumOn).join('e1', 'u9', null, (state) =>
          decideJoin(state, new Date('2026-10-24T08:00:00.000Z')),
        ),
      ).resolves.toEqual({ ok: false, refusal: 'MEMBERS_ONLY' });
      expect(prisma.participation.upsert).not.toHaveBeenCalled();
    });

    it('an active admin of the group is told to decideJoin, they join as the organizer does (QA-A085)', async () => {
      const { prisma } = setup(2);
      membersOnly(prisma, [{ status: 'active', role: 'admin' }] as never);
      const decide = jest
        .fn()
        .mockReturnValue({ ok: true, status: 'approved' });

      await new EventRepository(prisma, premiumOn).join(
        'e1',
        'u9',
        null,
        decide,
      );

      expect(decide).toHaveBeenCalledWith(
        expect.objectContaining({ isGroupAdmin: true, isOrganizer: false }),
      );
    });

    it('a member is no admin, their request waits for approval as before', async () => {
      const { prisma } = setup(2);
      membersOnly(prisma, [{ status: 'active', role: 'member' }] as never);
      const decide = jest.fn().mockReturnValue({ ok: true, status: 'pending' });

      await new EventRepository(prisma, premiumOn).join(
        'e1',
        'u9',
        null,
        decide,
      );

      expect(decide).toHaveBeenCalledWith(
        expect.objectContaining({ isGroupAdmin: false }),
      );
    });

    it('the organizer needs no membership: nothing is locked for it', async () => {
      const { prisma } = setup(2);
      membersOnly(prisma, [], 'u9');
      const decide = jest
        .fn()
        .mockReturnValue({ ok: true, status: 'approved' });

      await new EventRepository(prisma, premiumOn).join(
        'e1',
        'u9',
        null,
        decide,
      );

      expect(prisma.$queryRaw).not.toHaveBeenCalled();
      expect(decide).toHaveBeenCalledWith(
        expect.objectContaining({ isOutsideGroup: false }),
      );
    });
  });

  describe('people off the app (#556)', () => {
    const now = new Date('2026-10-24T08:00:00.000Z');
    const withOffApp = (
      approvedCount: number,
      offAppCount: number,
    ): ReturnType<typeof mockDeep<PrismaService>> => {
      const { prisma } = setup(approvedCount);
      prisma.event.findUnique.mockResolvedValue({
        status: 'published',
        startsAt: new Date('2026-10-25T16:00:00.000Z'),
        approvalMode: 'open',
        maxParticipants: 6,
        offAppCount,
        organizerUserId: 'u1',
      } as never);
      return prisma;
    };

    it('reads them with the event under the lock and hands them to the decision', async () => {
      const prisma = withOffApp(2, 3);
      const decide = jest
        .fn()
        .mockReturnValue({ ok: true, status: 'approved' });

      await new EventRepository(prisma, premiumOn).join(
        'e1',
        'u9',
        null,
        decide,
      );

      const lockAt = prisma.$executeRaw.mock.invocationCallOrder[0]!;
      // the second read of the event is the locked one
      const lockedReadAt = prisma.event.findUnique.mock.invocationCallOrder[1]!;
      expect(lockAt).toBeLessThan(lockedReadAt);
      expect(prisma.event.findUnique.mock.calls[1]![0]).toMatchObject({
        select: { offAppCount: true },
      });
      expect(decide).toHaveBeenCalledWith(
        expect.objectContaining({ approvedCount: 2, offAppCount: 3 }),
      );
    });

    it('4 approved + 2 off the app of 6 is full: the real rules refuse, nothing is written', async () => {
      const prisma = withOffApp(4, 2);

      await expect(
        new EventRepository(prisma, premiumOn).join('e1', 'u9', null, (state) =>
          decideJoin(state, now),
        ),
      ).resolves.toEqual({ ok: false, refusal: 'EVENT_FULL' });
      expect(prisma.participation.upsert).not.toHaveBeenCalled();
    });

    it('two joins for the last place next to the off-app people: the lock lets only one in', async () => {
      // 0 approved + 5 off the app of 6: one place left
      const prisma = withOffApp(0, 5);
      let approved = 0;
      prisma.participation.count.mockImplementation(
        (async () => approved) as never,
      );
      prisma.participation.upsert.mockImplementation((async () => {
        approved += 1;
      }) as never);
      // the row lock: one transaction after the other, as Postgres runs them
      let queue: Promise<unknown> = Promise.resolve();
      prisma.$transaction.mockImplementation(((
        run: (tx: PrismaService) => Promise<unknown>,
      ) => {
        const result = queue.then(() => run(prisma));
        queue = result.catch(() => undefined);
        return result;
      }) as never);
      const repository = new EventRepository(prisma, premiumOn);
      const join = (userId: string): ReturnType<EventRepository['join']> =>
        repository.join('e1', userId, null, (state) => decideJoin(state, now));

      const results = await Promise.all([join('u8'), join('u9')]);

      expect(results).toEqual([
        { ok: true, status: 'approved' },
        { ok: false, refusal: 'EVENT_FULL' },
      ]);
      expect(prisma.participation.upsert).toHaveBeenCalledTimes(1);
    });
  });

  it('writes nothing when the rules refuse', async () => {
    const { prisma } = setup(6);
    const decide = jest
      .fn()
      .mockReturnValue({ ok: false, refusal: 'EVENT_FULL' });

    await expect(
      new EventRepository(prisma, premiumOn).join('e1', 'u9', 'Ahoj', decide),
    ).resolves.toEqual({ ok: false, refusal: 'EVENT_FULL' });
    expect(prisma.participation.upsert).not.toHaveBeenCalled();
  });

  it('a request keeps its message, also over a withdrawn one (#175)', async () => {
    const { prisma } = setup(2);
    const decide = jest.fn().mockReturnValue({ ok: true, status: 'pending' });

    await new EventRepository(prisma, premiumOn).join(
      'e1',
      'u9',
      'Ahoj, hraju',
      decide,
    );

    expect(prisma.participation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          status: 'pending',
          message: 'Ahoj, hraju',
        }),
        update: expect.objectContaining({
          status: 'pending',
          message: 'Ahoj, hraju',
        }),
      }),
    );
  });

  it('joining at once drops the message: nobody would read it (#175)', async () => {
    const { prisma } = setup(2);
    const decide = jest.fn().mockReturnValue({ ok: true, status: 'approved' });

    await new EventRepository(prisma, premiumOn).join(
      'e1',
      'u9',
      'Ahoj',
      decide,
    );

    expect(prisma.participation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ message: null }),
        update: expect.objectContaining({ message: null }),
      }),
    );
  });
});

describe('EventRepository: the waitlist (PO-08, #547)', () => {
  const setup = (
    approvedCount: number,
    offAppCount = 0,
  ): { prisma: ReturnType<typeof mockDeep<PrismaService>> } => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.findUnique.mockResolvedValue({
      status: 'published',
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
      approvalMode: 'open',
      maxParticipants: 6,
      offAppCount,
      organizerUserId: 'u1',
    } as never);
    prisma.participation.findUnique.mockResolvedValue(null);
    prisma.participation.count.mockResolvedValue(approvedCount);
    return { prisma };
  };

  it('joining at once or by a request ends the waiting, in the same transaction', async () => {
    for (const status of ['approved', 'pending'] as const) {
      const { prisma } = setup(5);
      await new EventRepository(prisma, premiumOn).join(
        'e1',
        'u9',
        null,
        () => ({
          ok: true,
          status,
        }),
      );
      expect(prisma.eventWaitlist.deleteMany).toHaveBeenCalledWith({
        where: { eventId: 'e1', userId: 'u9' },
      });
      expect(
        prisma.participation.upsert.mock.invocationCallOrder[0]!,
      ).toBeLessThan(
        prisma.eventWaitlist.deleteMany.mock.invocationCallOrder[0]!,
      );
    }
  });

  it('a refused join keeps the waiting', async () => {
    const { prisma } = setup(6);
    await new EventRepository(prisma, premiumOn).join('e1', 'u9', null, () => ({
      ok: false,
      refusal: 'EVENT_FULL',
    }));
    expect(prisma.eventWaitlist.deleteMany).not.toHaveBeenCalled();
  });

  it('waiting decides under the same lock and on the same state as joining', async () => {
    const { prisma } = setup(6);
    const decide = jest.fn().mockReturnValue({ ok: true });

    await expect(
      new EventRepository(prisma, premiumOn).joinWaitlist('e1', 'u9', decide),
    ).resolves.toEqual({ ok: true });

    expect(prisma.$executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      prisma.participation.count.mock.invocationCallOrder[0]!,
    );
    expect(decide).toHaveBeenCalledWith(
      expect.objectContaining({
        approvedCount: 6,
        offAppCount: 0,
        maxParticipants: 6,
        isOrganizer: false,
        existingStatus: null,
      }),
    );
    expect(prisma.eventWaitlist.upsert).toHaveBeenCalledWith({
      where: { eventId_userId: { eventId: 'e1', userId: 'u9' } },
      create: { eventId: 'e1', userId: 'u9' },
      update: {},
    });
  });

  // #556: the people off the app take places, so the waitlist counts them too
  it('full only because of the people off the app: joining is refused, waiting is not', async () => {
    const before = new Date('2026-10-24T08:00:00.000Z');
    const joining = setup(4, 2).prisma;
    await expect(
      new EventRepository(joining, premiumOn).join('e1', 'u9', null, (state) =>
        decideJoin(state, before),
      ),
    ).resolves.toEqual({ ok: false, refusal: 'EVENT_FULL' });
    expect(joining.participation.upsert).not.toHaveBeenCalled();

    const waiting = setup(4, 2).prisma;
    await expect(
      new EventRepository(waiting, premiumOn).joinWaitlist(
        'e1',
        'u9',
        (state) => decideWaitlist(state, before),
      ),
    ).resolves.toEqual({ ok: true });
    expect(waiting.eventWaitlist.upsert).toHaveBeenCalled();
  });

  it('one place left next to the people off the app: joined, not waited for', async () => {
    const before = new Date('2026-10-24T08:00:00.000Z');
    const { prisma } = setup(4, 1);
    await expect(
      new EventRepository(prisma, premiumOn).joinWaitlist('e1', 'u9', (state) =>
        decideWaitlist(state, before),
      ),
    ).resolves.toEqual({ ok: false, refusal: 'NOT_FULL' });
    expect(prisma.eventWaitlist.upsert).not.toHaveBeenCalled();
  });

  it('waiting is never a participation: nothing is written there', async () => {
    const { prisma } = setup(6);
    await new EventRepository(prisma, premiumOn).joinWaitlist(
      'e1',
      'u9',
      () => ({
        ok: true,
      }),
    );
    expect(prisma.participation.upsert).not.toHaveBeenCalled();
    expect(prisma.participation.create).not.toHaveBeenCalled();
    expect(prisma.participation.update).not.toHaveBeenCalled();
    expect(prisma.participation.updateMany).not.toHaveBeenCalled();
  });

  it('a refusal writes nothing', async () => {
    const { prisma } = setup(5);
    await expect(
      new EventRepository(prisma, premiumOn).joinWaitlist('e1', 'u9', () => ({
        ok: false,
        refusal: 'NOT_FULL',
      })),
    ).resolves.toEqual({ ok: false, refusal: 'NOT_FULL' });
    expect(prisma.eventWaitlist.upsert).not.toHaveBeenCalled();
  });

  it('no such event → null', async () => {
    const { prisma } = setup(0);
    prisma.event.findUnique.mockReset();
    prisma.event.findUnique.mockResolvedValue(null);
    await expect(
      new EventRepository(prisma, premiumOn).joinWaitlist('e1', 'u9', () => ({
        ok: true,
      })),
    ).resolves.toBeNull();
  });

  it('leaving the waitlist deletes only that entry', async () => {
    const prisma = mockDeep<PrismaService>();
    await new EventRepository(prisma, premiumOn).leaveWaitlist('e1', 'u9');
    expect(prisma.eventWaitlist.deleteMany).toHaveBeenCalledWith({
      where: { eventId: 'e1', userId: 'u9' },
    });
  });

  it('isOnWaitlist reads the entry', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.eventWaitlist.findUnique.mockResolvedValueOnce({
      eventId: 'e1',
    } as never);
    const repository = new EventRepository(prisma, premiumOn);
    await expect(repository.isOnWaitlist('e1', 'u9')).resolves.toBe(true);
    prisma.eventWaitlist.findUnique.mockResolvedValueOnce(null);
    await expect(repository.isOnWaitlist('e1', 'u9')).resolves.toBe(false);
  });
});

describe('EventRepository: the waitlist is told again once the event is full (review #550)', () => {
  const setup = (
    countsInOrder: number[],
    maxParticipants: number | null = 6,
    offAppCount = 0,
  ): ReturnType<typeof mockDeep<PrismaService>> => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.findUnique.mockResolvedValue({
      status: 'published',
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
      endsAt: null,
      minParticipants: 1,
      approvalMode: 'open',
      maxParticipants,
      offAppCount,
      organizerUserId: 'u1',
      visibility: 'public',
      groupId: null,
    } as never);
    prisma.participation.findUnique.mockResolvedValue(null);
    prisma.eventWaitlist.findMany.mockResolvedValue([]);
    prisma.participation.findMany.mockResolvedValue([
      { userId: 'u5', status: 'pending' },
    ] as never);
    for (const count of countsInOrder) {
      prisma.participation.count.mockResolvedValueOnce(count);
    }
    return prisma;
  };
  // a place taken by someone new: everyone hears of the next one again (review #696, QA-A205)
  const rearmed = {
    where: { eventId: 'e1', notifiedAt: { not: null } },
    data: { notifiedAt: null },
  };

  it('keeps the marks of the last 12 hours only when the place goes back to who just left it (QA-A023)', async () => {
    const prisma = setup([5, 6]);
    prisma.participation.findUnique.mockResolvedValue({
      status: 'withdrawn',
      updatedAt: new Date(),
    } as never);
    const before = Date.now();
    await new EventRepository(prisma, premiumOn).join('e1', 'u9', null, () => ({
      ok: true,
      status: 'approved',
    }));
    const [args] = prisma.eventWaitlist.updateMany.mock.calls[0]!;
    const cutoff = (args as { where: { notifiedAt: { lt: Date } } }).where
      .notifiedAt.lt;
    const hours = (before - cutoff.getTime()) / 3_600_000;
    expect(hours).toBeGreaterThan(11.99);
    expect(hours).toBeLessThan(12.01);
  });

  it('a join taking the last place clears notifiedAt, in the same transaction', async () => {
    const prisma = setup([5, 6]);
    await new EventRepository(prisma, premiumOn).join('e1', 'u9', null, () => ({
      ok: true,
      status: 'approved',
    }));
    expect(prisma.eventWaitlist.updateMany).toHaveBeenCalledWith(rearmed);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('a join leaving a place free keeps it: the announced place is still there', async () => {
    const prisma = setup([4, 5]);
    await new EventRepository(prisma, premiumOn).join('e1', 'u9', null, () => ({
      ok: true,
      status: 'approved',
    }));
    expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();
  });

  it('a request takes no place: nothing is cleared', async () => {
    const prisma = setup([5]);
    await new EventRepository(prisma, premiumOn).join('e1', 'u9', null, () => ({
      ok: true,
      status: 'pending',
    }));
    expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();
  });

  it('an approval into the last place clears it', async () => {
    const prisma = setup([5, 6]);
    await new EventRepository(prisma, premiumOn).decideRequests(
      'e1',
      ['u5'],
      'approved',
      () => ({ ok: true }),
      new Date('2026-10-24T08:00:00.000Z'),
    );
    expect(prisma.eventWaitlist.updateMany).toHaveBeenCalledWith(rearmed);
  });

  it('a rejection frees nothing and takes nothing: nothing is cleared', async () => {
    const prisma = setup([5]);
    await new EventRepository(prisma, premiumOn).decideRequests(
      'e1',
      ['u5'],
      'rejected',
      () => ({ ok: true }),
      new Date('2026-10-24T08:00:00.000Z'),
    );
    expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();
  });

  it('a maximum lowered to the places taken clears it', async () => {
    const prisma = setup([5, 5], 5);
    await new EventRepository(prisma, premiumOn).updateEvent(
      'e1',
      () => ({
        ok: true,
        data: { maxParticipants: 5 },
      }),
      assignNow,
    );
    expect(prisma.eventWaitlist.updateMany).toHaveBeenCalledWith(rearmed);
  });

  // the place stood free in the last day before the start, when nobody gets it by themselves
  it('moved further away, the event gives a place that stood free to who waits', async () => {
    const prisma = setup([5, 5]);
    prisma.eventWaitlist.findMany.mockResolvedValue([
      { userId: 'u7' },
    ] as never);
    prisma.eventWaitlist.deleteMany.mockResolvedValue({ count: 1 });
    prisma.participation.findMany.mockResolvedValue([]);
    await expect(
      new EventRepository(prisma, premiumOn).updateEvent(
        'e1',
        () => ({
          ok: true,
          data: { startsAt: new Date('2026-10-25T16:00:00.000Z') },
        }),
        assignNow,
      ),
    ).resolves.toMatchObject({ ok: true, assigned: ['u7'] });
  });

  // #556: the people off the app fill places like a join does
  it('a join taking the last place next to the people off the app clears it', async () => {
    const prisma = setup([3, 4], 6, 2);
    await new EventRepository(prisma, premiumOn).join('e1', 'u9', null, () => ({
      ok: true,
      status: 'approved',
    }));
    expect(prisma.eventWaitlist.updateMany).toHaveBeenCalledWith(rearmed);
  });

  it('more people off the app until the event is full clear it, as a join does', async () => {
    const prisma = setup([4, 4], 6, 2);
    await new EventRepository(prisma, premiumOn).updateEvent(
      'e1',
      () => ({
        ok: true,
        data: { offAppCount: 2 },
      }),
      assignNow,
    );
    expect(prisma.eventWaitlist.updateMany).toHaveBeenCalledWith(rearmed);
  });

  it('more people off the app with a place still free keep it', async () => {
    const prisma = setup([3, 3], 6, 2);
    await new EventRepository(prisma, premiumOn).updateEvent(
      'e1',
      () => ({
        ok: true,
        data: { offAppCount: 2 },
      }),
      assignNow,
    );
    expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();
  });

  it('a change without the maximum touches nothing', async () => {
    const prisma = setup([5]);
    await new EventRepository(prisma, premiumOn).updateEvent(
      'e1',
      () => ({
        ok: true,
        data: { title: 'Deskovky' },
      }),
      assignNow,
    );
    expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();
  });

  it('no maximum is never full', async () => {
    const prisma = setup([5, 5], null);
    await new EventRepository(prisma, premiumOn).updateEvent(
      'e1',
      () => ({
        ok: true,
        data: { maxParticipants: null },
      }),
      assignNow,
    );
    expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();
  });
});

describe('EventRepository.findPendingRequests', () => {
  it('returns each request with its message (#175)', async () => {
    const prisma = mockDeep<PrismaService>();
    const updatedAt = new Date('2026-10-24T10:00:00.000Z');
    prisma.participation.findMany.mockResolvedValue([
      {
        updatedAt,
        message: 'Ahoj',
        user: { id: 'u4', name: 'Jakub', nickname: 'Jakub' },
      },
      {
        updatedAt,
        message: null,
        user: { id: 'u5', name: 'Jana', nickname: 'Jana' },
      },
    ] as never);

    await expect(
      new EventRepository(prisma, premiumOn).findPendingRequests('e1'),
    ).resolves.toEqual([
      {
        id: 'u4',
        name: 'Jakub',
        nickname: 'Jakub',
        requestedAt: updatedAt,
        message: 'Ahoj',
      },
      {
        id: 'u5',
        name: 'Jana',
        nickname: 'Jana',
        requestedAt: updatedAt,
        message: null,
      },
    ]);
    expect(prisma.participation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { eventId: 'e1', status: 'pending' } }),
    );
  });
});

describe('EventRepository.findEventDetail (#543)', () => {
  it('reads the practical facts with the detail', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findUnique.mockResolvedValue({
      id: 'e1',
      title: 'Florbal',
      description: null,
      startsAt: new Date('2026-11-20T18:00:00.000Z'),
      endsAt: null,
      address: 'Hala',
      lat: 50.11,
      lng: 14.5,
      activity: {
        id: 'a1',
        slug: 'florbal',
        name: 'Florbal',
        keywords: [],
        category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'ball' },
      },
      locality: { id: 'l1', slug: 'praha-9', name: 'Praha 9' },
      organizer: { id: 'u1', name: 'Petra', nickname: 'Petra' },
      group: null,
      minParticipants: 4,
      maxParticipants: 10,
      approvalMode: 'open',
      emailOnJoin: false,
      visibility: 'public',
      status: 'published',
      cancelReason: null,
      promotedUntil: null,
      imageKey: null,
      priceCzk: 0,
      level: 'all',
      whatToBring: 'Hokejka',
      _count: { participations: 2 },
    } as never);

    await expect(
      new EventRepository(prisma, premiumOn).findEventDetail('e1', new Date()),
    ).resolves.toMatchObject({
      priceCzk: 0,
      level: 'all',
      whatToBring: 'Hokejka',
    });
  });
});

describe('EventRepository.updateEvent', () => {
  const stored = {
    status: 'published',
    startsAt: new Date('2026-10-24T16:00:00.000Z'),
    endsAt: null,
    minParticipants: 3,
    maxParticipants: 6,
    offAppCount: 0,
  };
  const setup = (): ReturnType<typeof mockDeep<PrismaService>> => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.findUnique.mockResolvedValue(stored as never);
    prisma.participation.count.mockResolvedValue(5);
    return prisma;
  };

  it('locks the event row before it reads it, then writes what was decided', async () => {
    const prisma = setup();
    const endsAt = new Date('2026-10-25T19:00:00.000Z');
    const decide = jest.fn().mockReturnValue({
      ok: true,
      data: { maxParticipants: 8, endsAt },
    });

    await expect(
      new EventRepository(prisma, premiumOn).updateEvent(
        'e1',
        decide,
        assignNow,
      ),
    ).resolves.toEqual({
      ok: true,
      data: { maxParticipants: 8, endsAt },
      assigned: [],
    });
    expect(prisma.$executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      prisma.event.findUnique.mock.invocationCallOrder[0]!,
    );
    expect(decide).toHaveBeenCalledWith({ ...stored, approvedCount: 5 });
    expect(prisma.event.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { maxParticipants: 8, endsAt },
    });
  });

  it('writes nothing when the change is refused', async () => {
    const prisma = setup();
    const refused = {
      ok: false,
      refusal: { code: 'INVALID_CAPACITY', problem: 'Maximum…' },
    } as const;

    await expect(
      new EventRepository(prisma, premiumOn).updateEvent(
        'e1',
        () => refused,
        assignNow,
      ),
    ).resolves.toEqual(refused);
    expect(prisma.event.update).not.toHaveBeenCalled();
  });

  describe('people off the app (#556)', () => {
    const now = new Date('2026-10-24T08:00:00.000Z');
    // 5 approved of 6, the event ahead of `now`
    const ahead = (): ReturnType<typeof mockDeep<PrismaService>> => {
      const prisma = setup();
      prisma.event.findUnique.mockResolvedValue({
        ...stored,
        startsAt: new Date('2026-10-30T16:00:00.000Z'),
      } as never);
      return prisma;
    };

    it('past the free places: refused under the lock, nothing written', async () => {
      const prisma = ahead();

      await expect(
        new EventRepository(prisma, premiumOn).updateEvent(
          'e1',
          (state) => decideUpdate(state, { offAppCount: 2 }, now),
          now,
        ),
      ).resolves.toEqual({
        ok: false,
        refusal: {
          code: 'INVALID_CAPACITY',
          problem: 'Mimo aplikaci můžeš zadat nejvýš 1, víc míst akce nemá.',
        },
      });
      expect(prisma.event.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({ offAppCount: true }),
        }),
      );
      expect(prisma.event.update).not.toHaveBeenCalled();
    });

    it('as many as fit are written', async () => {
      const prisma = ahead();

      await new EventRepository(prisma, premiumOn).updateEvent(
        'e1',
        (state) => decideUpdate(state, { offAppCount: 1 }, now),
        now,
      );

      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: { offAppCount: 1 },
      });
    });
  });
});

describe('EventRepository.findPlacement', () => {
  const now = new Date('2026-10-23T08:00:00.000Z');
  const until = new Date('2026-10-24T10:00:00.000Z');

  it('until when the event is topped and promoted', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findUnique.mockResolvedValue({
      status: 'published',
      startsAt: new Date('2026-10-25T10:00:00.000Z'),
      promotedUntil: null,
      promotions: [{ endsAt: until }],
    } as never);

    await expect(
      new EventRepository(prisma, premiumOn).findPlacement('e1', now),
    ).resolves.toEqual({ promotedUntil: null, recommendedUntil: until });
  });

  it('nothing with the paid plan off, without asking', async () => {
    const prisma = mockDeep<PrismaService>();

    await expect(
      new EventRepository(prisma, premiumOff).findPlacement('e1', now),
    ).resolves.toBeNull();
    expect(prisma.event.findUnique).not.toHaveBeenCalled();
  });
});

describe('EventRepository.findMyEvents', () => {
  const now = new Date('2026-10-23T08:00:00.000Z');

  // what Prisma returns for the include; only the parts the mapping reads matter
  const aRow = (
    participations: { userId: string; status: string }[],
    status = 'published',
    ratings: { eventStars: number; deletedAt: Date | null }[] = [],
  ): Record<string, unknown> => ({
    id: 'e1',
    title: 'Deskovky',
    startsAt: new Date('2026-10-24T16:00:00.000Z'),
    endsAt: null,
    address: 'Herna Karlín, Křižíkova 52, Praha 8',
    lat: 50.09,
    lng: 14.45,
    status,
    minParticipants: 3,
    maxParticipants: 6,
    offAppCount: 0,
    promotedUntil: null,
    activity: {
      id: 'a1',
      slug: 'deskove-hry',
      name: 'Deskové hry',
      category: { id: 'c1', slug: 'hry', name: 'Hry', icon: 'dice' },
    },
    locality: { id: 'l1', slug: 'praha-8', name: 'Praha 8' },
    organizer: { id: 'u-org', name: 'Petra', nickname: 'Petra' },
    group: null,
    _count: { participations: 2 },
    participations,
    ratings,
  });

  it('attending: an event I wait for a place at is listed with it (PO-08, #547)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([
      { ...aRow([]), waitlist: [{ userId: 'u1' }] },
    ] as never);

    const [event] = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'attending',
      userId: 'u1',
      now,
      limit: 200,
    });

    expect(event).toMatchObject({ myParticipation: null, isOnWaitlist: true });
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          waitlist: { where: { userId: 'u1' }, select: { userId: true } },
        }),
      }),
    );
  });

  it('organizing: the waitlist is not loaded, nobody waits there', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([aRow([])] as never);

    const [event] = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'organizing',
      userId: 'u1',
      now,
      limit: 200,
    });

    expect(event!.isOnWaitlist).toBe(false);
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({ waitlist: false }),
      }),
    );
  });

  it('attending: loads only the user’s own participation and its status', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([
      aRow([{ userId: 'u1', status: 'pending' }]),
    ] as never);

    const [event] = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'attending',
      userId: 'u1',
      now,
      limit: 200,
    });

    expect(event).toMatchObject({
      id: 'e1',
      status: 'published',
      myParticipation: 'pending',
      pendingRequests: null,
      capacity: { approvedCount: 2, missingToMin: 1 },
    });
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          participations: {
            where: { userId: 'u1' },
            select: { userId: true, status: true },
          },
        }),
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        take: 200,
      }),
    );
  });

  it('saved: what is ahead the soonest first, then what is over or cancelled the latest first (#80)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany
      .mockResolvedValueOnce([
        { ...aRow([]), id: 'ahead-1' },
        { ...aRow([]), id: 'ahead-2' },
      ] as never)
      .mockResolvedValueOnce([
        { ...aRow([], 'cancelled'), id: 'over-1' },
        { ...aRow([]), id: 'over-2' },
      ] as never);

    const events = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'saved',
      userId: 'u1',
      now,
      limit: 3,
    });

    // at most the limit, the upcoming ones first
    expect(events.map((event) => event.id)).toEqual([
      'ahead-1',
      'ahead-2',
      'over-1',
    ]);
    expect(events[2]?.status).toBe('cancelled');
    const [ahead, over] = prisma.event.findMany.mock.calls.map(
      ([args]) => args,
    );
    // a cancelled one still to come goes with the over ones, the latest first (review #710)
    expect(ahead).toMatchObject({
      where: {
        AND: expect.arrayContaining([
          { AND: [eventNotOverWhere(now), { status: 'published' }] },
        ]),
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: 3,
    });
    expect(over).toMatchObject({
      where: {
        AND: expect.arrayContaining([
          { OR: [eventOverWhere(now), { status: 'cancelled' }] },
        ]),
      },
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      take: 3,
    });
  });

  it('a members-only event says so on its card (QA-13)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([
      { ...aRow([]), visibility: 'members' },
      { ...aRow([]), id: 'e2', visibility: 'public' },
    ] as never);

    const events = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'groups',
      userId: 'u1',
      now,
      limit: 200,
    });

    expect(events.map((event) => event.membersOnly)).toEqual([true, false]);
  });

  describe('until when the events I organize are topped and promoted', () => {
    const until = new Date('2026-10-24T10:00:00.000Z');
    const organizing = async (
      userId: string,
      config: Config,
    ): Promise<{ prisma: DeepMockProxy<PrismaService>; event: MyEvent }> => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findMany.mockResolvedValue([
        { ...aRow([]), promotedUntil: until, promotions: [{ endsAt: until }] },
      ] as never);
      const [event] = await new EventRepository(prisma, config).findMyEvents({
        tab: 'organizing',
        userId,
        now,
        limit: 200,
      });
      return { prisma, event: event! };
    };

    it('its organizer gets both ends, of what runs now', async () => {
      const { prisma, event } = await organizing('u-org', premiumOn);

      expect(event).toMatchObject({
        promotedUntil: until,
        recommendedUntil: until,
      });
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            promotions: expect.objectContaining({
              where: {
                refundedAt: null,
                startsAt: { lte: now },
                endsAt: { gt: now },
              },
            }),
          }),
        }),
      );
    });

    it('a fellow admin of the group gets only the tag', async () => {
      const { event } = await organizing('u-admin', premiumOn);

      expect(event.isPromoted).toBe(true);
      expect(event.promotedUntil).toBeUndefined();
      expect(event.recommendedUntil).toBeUndefined();
    });

    it('with the paid plan off the promotions aren’t loaded', async () => {
      const { prisma } = await organizing('u-org', premiumOff);

      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({ promotions: false }),
        }),
      );
    });
  });

  it('organizing: counts the waiting requests, the organizer’s own place apart', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([
      aRow(
        [
          { userId: 'u-org', status: 'approved' },
          { userId: 'u2', status: 'pending' },
          { userId: 'u3', status: 'pending' },
        ],
        'cancelled',
      ),
    ] as never);

    const [event] = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'organizing',
      userId: 'u-org',
      now,
      limit: 200,
    });

    expect(event).toMatchObject({
      status: 'cancelled',
      myParticipation: 'approved',
      pendingRequests: 2,
    });
  });

  it('organizing without joining: no participation of my own', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([aRow([])] as never);

    const [event] = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'organizing',
      userId: 'u-org',
      now,
      limit: 200,
    });

    expect(event).toMatchObject({ myParticipation: null, pendingRequests: 0 });
  });

  it('past: the latest first, with the user’s place (#367)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([
      aRow([{ userId: 'u1', status: 'approved' }], 'cancelled'),
    ] as never);

    const [event] = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'past',
      userId: 'u1',
      now,
      limit: 200,
    });

    expect(event).toMatchObject({
      status: 'cancelled',
      myParticipation: 'approved',
      pendingRequests: null,
      myEventStars: null,
      myRatingDeleted: false,
    });
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
        take: 200,
      }),
    );
  });

  it('past: sends the stars I gave, from my own rating (#367)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([
      aRow([{ userId: 'u1', status: 'approved' }], 'published', [
        { eventStars: 4, deletedAt: null },
      ]),
    ] as never);

    const [event] = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'past',
      userId: 'u1',
      now,
      limit: 200,
    });

    expect(event).toMatchObject({ myEventStars: 4, myRatingDeleted: false });
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          ratings: {
            where: { userId: 'u1' },
            select: { eventStars: true, deletedAt: true },
          },
        }),
      }),
    );
  });

  // review #368: the card mustn't offer „Ohodnotit“ the rating page then refuses (RATING_DELETED)
  it('past: a rating deleted by moderation gives no stars and says it was deleted', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([
      aRow([{ userId: 'u1', status: 'approved' }], 'published', [
        { eventStars: 2, deletedAt: new Date('2026-10-25T08:00:00.000Z') },
      ]),
    ] as never);

    const [event] = await new EventRepository(prisma, premiumOn).findMyEvents({
      tab: 'past',
      userId: 'u1',
      now,
      limit: 200,
    });

    expect(event).toMatchObject({ myEventStars: null, myRatingDeleted: true });
  });

  it.each(['attending', 'organizing', 'groups'] as const)(
    '%s loads no ratings: an upcoming event has none (review #368)',
    async (tab) => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findMany.mockResolvedValue([aRow([])] as never);

      const [event] = await new EventRepository(prisma, premiumOn).findMyEvents(
        {
          tab,
          userId: 'u1',
          now,
          limit: 200,
        },
      );

      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({ ratings: false }),
        }),
      );
      expect(event).toMatchObject({
        myEventStars: null,
        myRatingDeleted: false,
      });
    },
  );
});

describe('EventRepository.decideRequests (#53)', () => {
  const now = new Date('2026-10-24T08:00:00.000Z');
  const setup = (): ReturnType<typeof mockDeep<PrismaService>> => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.findUnique.mockResolvedValue({
      status: 'published',
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
      maxParticipants: 6,
      offAppCount: 0,
    } as never);
    prisma.participation.findMany.mockResolvedValue([
      { userId: 'u5', status: 'pending' },
    ] as never);
    prisma.participation.count.mockResolvedValue(5);
    return prisma;
  };

  it('locks the event row before it counts the places; a missing request reads as none', async () => {
    const prisma = setup();
    const decide = jest.fn().mockReturnValue({ ok: true });

    await new EventRepository(prisma, premiumOn).decideRequests(
      'e1',
      ['u5', 'u6'],
      'approved',
      decide,
      now,
    );

    expect(prisma.$executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      prisma.participation.count.mock.invocationCallOrder[0]!,
    );
    expect(decide).toHaveBeenCalledWith(
      expect.objectContaining({
        approvedCount: 5,
        maxParticipants: 6,
        requestStatuses: ['pending', null],
      }),
    );
  });

  it('approves only waiting requests, with the time of approval', async () => {
    const prisma = setup();

    await new EventRepository(prisma, premiumOn).decideRequests(
      'e1',
      ['u5'],
      'approved',
      () => ({ ok: true }),
      now,
    );

    expect(prisma.participation.updateMany).toHaveBeenCalledWith({
      where: { eventId: 'e1', userId: { in: ['u5'] }, status: 'pending' },
      data: { status: 'approved', approvedAt: now },
    });
  });

  it('writes nothing when the rules refuse, e.g. the last place is gone', async () => {
    const prisma = setup();

    await expect(
      new EventRepository(prisma, premiumOn).decideRequests(
        'e1',
        ['u5'],
        'approved',
        () => ({ ok: false, refusal: 'EVENT_FULL' }),
        now,
      ),
    ).resolves.toEqual({ ok: false, refusal: 'EVENT_FULL' });
    expect(prisma.participation.updateMany).not.toHaveBeenCalled();
  });

  it('the people off the app (#556) take places too: 5 approved + 1 off the app of 6 approves nobody', async () => {
    const prisma = setup();
    prisma.event.findUnique.mockResolvedValue({
      status: 'published',
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
      maxParticipants: 6,
      offAppCount: 1,
    } as never);

    await expect(
      new EventRepository(prisma, premiumOn).decideRequests(
        'e1',
        ['u5'],
        'approved',
        (state) => decideRequests(state, 'approve', now),
        now,
      ),
    ).resolves.toEqual({ ok: false, refusal: 'EVENT_FULL' });
    expect(prisma.participation.updateMany).not.toHaveBeenCalled();
  });
});

describe('EventRepository.leave', () => {
  it('takes the event lock before it reads the participation (#53)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.findUnique.mockResolvedValue({
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
    } as never);
    prisma.participation.findUnique.mockResolvedValue({
      status: 'pending',
    } as never);

    await new EventRepository(prisma, premiumOn).leave(
      'e1',
      'u5',
      () => ({
        ok: true,
      }),
      assignNow,
    );

    expect(prisma.$executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      prisma.participation.findUnique.mock.invocationCallOrder[0]!,
    );
    expect(prisma.participation.update).toHaveBeenCalledWith({
      where: { eventId_userId: { eventId: 'e1', userId: 'u5' } },
      data: { status: 'withdrawn', approvedAt: null },
    });
    // the withdrawn request no longer lights the organizer's bell, the row stays (QA-A256)
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: {
        type: 'request_received',
        targetType: 'event',
        targetId: 'e1',
        actorId: 'u5',
        readAt: null,
      },
      data: { readAt: expect.any(Date) },
    });
    expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
  });

  it('leaving with a place touches no upozornění', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.findUnique.mockResolvedValue({
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
    } as never);
    prisma.participation.findUnique.mockResolvedValue({
      status: 'approved',
    } as never);

    await new EventRepository(prisma, premiumOn).leave(
      'e1',
      'u5',
      () => ({
        ok: true,
      }),
      assignNow,
    );

    expect(prisma.notification.updateMany).not.toHaveBeenCalled();
  });
});

describe('EventRepository: the request message stays with the organizer (#175)', () => {
  const now = new Date('2026-10-24T10:00:00.000Z');
  const queries = (
    prisma: ReturnType<typeof mockDeep<PrismaService>>,
  ): string =>
    JSON.stringify([
      prisma.event.findMany.mock.calls,
      prisma.event.findUnique.mock.calls,
      prisma.participation.findMany.mock.calls,
      prisma.participation.findUnique.mock.calls,
      (prisma.participation.groupBy as unknown as jest.Mock).mock.calls,
    ]);

  it('the list, the detail, Moje akce and the participants never load it', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([]);
    prisma.event.findUnique.mockResolvedValue(null);
    prisma.participation.findMany.mockResolvedValue([]);
    prisma.participation.findUnique.mockResolvedValue(null);
    (prisma.participation.groupBy as unknown as jest.Mock).mockResolvedValue(
      [],
    );
    const repository = new EventRepository(prisma, premiumOn);

    await repository.findPublicEvents({ filters: {}, now, limit: 10 });
    await repository.countInterest({}, now);
    await repository.findEventDetail('e1', now);
    await repository.findApprovedParticipants('e1');
    await repository.findParticipationStatus('e1', 'u1');
    for (const tab of MY_EVENTS_TABS) {
      await repository.findMyEvents({ tab, userId: 'u1', now, limit: 10 });
    }

    expect(queries(prisma)).not.toContain('message');
  });
  describe('createMessage (#176)', () => {
    const since = new Date('2026-11-07T23:00:00.000Z');
    const input = { subject: 'Sraz u vchodu', body: 'Vezmi si sálovky.' };
    const created = {
      id: 'm1',
      ...input,
      createdAt: since,
      sender: { id: 'u1', name: 'Petra', nickname: 'Petra' },
    };

    const setup = (
      event: { status: 'published' | 'cancelled' } | null,
      sentToday: number,
    ): ReturnType<typeof mockDeep<PrismaService>> => {
      const prisma = mockDeep<PrismaService>();
      // the callback form: the mock itself stands in for the transaction client
      prisma.$transaction.mockImplementation(((
        run: (tx: typeof prisma) => unknown,
      ) => run(prisma)) as never);
      prisma.event.findUnique.mockResolvedValue(event as never);
      prisma.eventMessage.count.mockResolvedValue(sentToday);
      prisma.eventMessage.create.mockResolvedValue(created as never);
      return prisma;
    };

    it("locks the event, counts today's and writes when the decision allows", async () => {
      const prisma = setup({ status: 'published' }, 9);
      const decide = jest.fn().mockReturnValue({ ok: true });

      await expect(
        new EventRepository(prisma, premiumOn).createMessage(
          'e1',
          'u1',
          input,
          since,
          decide,
        ),
      ).resolves.toEqual({ ok: true, message: created });
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prisma.eventMessage.count).toHaveBeenCalledWith({
        where: { eventId: 'e1', createdAt: { gte: since } },
      });
      expect(decide).toHaveBeenCalledWith({
        eventStatus: 'published',
        sentToday: 9,
      });
      expect(prisma.eventMessage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { eventId: 'e1', senderId: 'u1', ...input },
        }),
      );
    });

    it('writes nothing when the decision refuses', async () => {
      const prisma = setup({ status: 'published' }, 10);

      await expect(
        new EventRepository(prisma, premiumOn).createMessage(
          'e1',
          'u1',
          input,
          since,
          () => ({
            ok: false,
            refusal: 'MESSAGE_LIMIT',
          }),
        ),
      ).resolves.toEqual({ ok: false, refusal: 'MESSAGE_LIMIT' });
      expect(prisma.eventMessage.create).not.toHaveBeenCalled();
    });

    it('an event gone in the meantime is null', async () => {
      const prisma = setup(null, 0);

      await expect(
        new EventRepository(prisma, premiumOn).createMessage(
          'e1',
          'u1',
          input,
          since,
          () => ({
            ok: true,
          }),
        ),
      ).resolves.toBeNull();
      expect(prisma.eventMessage.create).not.toHaveBeenCalled();
    });
  });
});

describe('EventRepository – Proběhlé (#61)', () => {
  const at = new Date('2026-10-23T08:00:00.000Z');

  it('a later page behind the topped ones: every event in its place, a topped one as ordinary (QA-A080)', async () => {
    const prisma = mockDeep<PrismaService>();
    // what the mapping reads of a row; topped until a week later
    const toppedMeanwhile = {
      id: 'e-topped',
      title: 'Deskovky',
      description: null,
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
      endsAt: null,
      address: 'Herna Karlín',
      lat: 50.09,
      lng: 14.45,
      activity: {
        id: 'a1',
        slug: 'deskove-hry',
        name: 'Deskové hry',
        keywords: [],
        category: { id: 'c1', slug: 'hry', name: 'Hry', icon: 'dice' },
      },
      locality: { id: 'l1', slug: 'praha-8', name: 'Praha 8' },
      organizer: { id: 'u-org', name: 'Petra', nickname: 'Petra' },
      group: null,
      minParticipants: null,
      maxParticipants: 6,
      offAppCount: 0,
      approvalMode: 'open',
      imageKey: null,
      visibility: 'public',
      promotedUntil: new Date('2026-10-30T08:00:00.000Z'),
      _count: { participations: 2 },
    };
    prisma.event.findMany.mockResolvedValue([toppedMeanwhile] as never);
    const filters = { localityId: 'praha' };
    const after = {
      isPromoted: false,
      key: 0,
      startsAt: new Date('2026-10-24T17:00:00.000Z'),
      id: 'e9',
    };

    const events = await new EventRepository(
      prisma,
      premiumOn,
    ).findPublicEvents({ filters, now: at, limit: 10, after });

    // one query, with nothing topped left out
    expect(prisma.event.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            buildPublicEventsWhere(filters, at),
            {
              OR: [
                { startsAt: { gt: after.startsAt } },
                { startsAt: after.startsAt, id: { gt: 'e9' } },
              ],
            },
          ],
        },
      }),
    );
    expect(events.map(({ id, isPromoted }) => ({ id, isPromoted }))).toEqual([
      { id: 'e-topped', isPromoted: false },
    ]);
  });

  it.each([
    [{}, 'asc'],
    [{ past: true }, 'desc'],
  ] as const)('lists %j %s by the start', async (filters, order) => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([]);

    await new EventRepository(prisma, premiumOn).findPublicEvents({
      filters,
      now: at,
      limit: 10,
    });

    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: buildPublicEventsWhere(filters, at),
        orderBy: [{ startsAt: order }, { id: order }],
      }),
    );
  });

  it('upcoming in a locality: also asks for the topped events of the same filters (#69); Proběhlé and all of Czechia not', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.event.findMany.mockResolvedValue([]);
    const repository = new EventRepository(prisma, premiumOn);
    const filters = { localityId: 'praha' };

    await repository.findPublicEvents({ filters, now: at, limit: 10 });
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            buildPublicEventsWhere(filters, at),
            { promotedUntil: { gt: at } },
          ],
        },
      }),
    );

    for (const other of [{ ...filters, past: true }, {}]) {
      prisma.event.findMany.mockClear();
      await repository.findPublicEvents({
        filters: other,
        now: at,
        limit: 10,
      });
      expect(prisma.event.findMany).toHaveBeenCalledTimes(1);
    }
  });

  describe('topping switched off (PREMIUM_ENABLED=false, #354)', () => {
    const filters = { localityId: 'praha' };
    const row = (
      id: string,
      startsAt: string,
      promotedUntil: Date | null,
    ): Record<string, unknown> => ({
      id,
      title: id,
      description: '',
      startsAt: new Date(startsAt),
      endsAt: null,
      address: 'Praha',
      lat: 50.08,
      lng: 14.42,
      status: 'published',
      visibility: 'public',
      approvalMode: 'auto',
      imageKey: null,
      minParticipants: 2,
      maxParticipants: 6,
      promotedUntil,
      activity: {
        id: 'a1',
        slug: 'beh',
        name: 'Běh',
        keywords: [],
        category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'run' },
      },
      locality: { id: 'l1', slug: 'praha', name: 'Praha' },
      organizer: { id: 'u1', name: 'Petra', nickname: 'Petra' },
      group: null,
      _count: { participations: 1 },
    });
    // e2 is topped until next week, e1 starts sooner
    const rows = [
      row('e1', '2026-10-24T16:00:00.000Z', null),
      row('e2', '2026-10-25T16:00:00.000Z', new Date('2026-10-30T00:00:00Z')),
    ];

    it('on: the topped event goes first and says so', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findMany.mockResolvedValue(rows as never);

      const events = await new EventRepository(
        prisma,
        premiumOn,
      ).findPublicEvents({ filters, now: at, limit: 10 });

      expect(events.map((e) => [e.id, e.isPromoted])).toEqual([
        ['e2', true],
        ['e1', false],
      ]);
    });

    it("off: nothing is topped, the order stays by the start and topped ones aren't looked up", async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findMany.mockResolvedValue(rows as never);

      const events = await new EventRepository(
        prisma,
        premiumOff,
      ).findPublicEvents({ filters, now: at, limit: 10 });

      expect(events.map((e) => [e.id, e.isPromoted])).toEqual([
        ['e1', false],
        ['e2', false],
      ]);
      expect(prisma.event.findMany).toHaveBeenCalledTimes(1);
    });

    it("off: the detail isn't topped either, though promotedUntil stays", async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findUnique.mockResolvedValue({
        ...rows[1],
        participations: [],
      } as never);

      const detail = await new EventRepository(
        prisma,
        premiumOff,
      ).findEventDetail('e2', at);

      expect(detail?.isPromoted).toBe(false);
      expect(prisma.event.update).not.toHaveBeenCalled();
    });
  });

  it('averages the event stars without deleted ratings', async () => {
    const prisma = mockDeep<PrismaService>();
    // groupBy's overloads hide the mock's type
    (prisma.rating.groupBy as unknown as jest.Mock).mockResolvedValue([
      { eventId: 'e1', _sum: { eventStars: 9 }, _count: { _all: 2 } },
    ] as never);

    const ratings = await new EventRepository(prisma, premiumOn).eventRatings([
      'e1',
      'e2',
    ]);

    expect(ratings).toEqual(new Map([['e1', { average: 4.5, count: 2 }]]));
    expect(prisma.rating.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { eventId: { in: ['e1', 'e2'] }, deletedAt: null },
      }),
    );
  });

  it('asks nothing for no events', async () => {
    const prisma = mockDeep<PrismaService>();
    await expect(
      new EventRepository(prisma, premiumOn).eventRatings([]),
    ).resolves.toEqual(new Map());
    expect(prisma.rating.groupBy).not.toHaveBeenCalled();
  });

  describe('replaceImage (#77)', () => {
    const startsAt = new Date('2026-10-25T16:00:00.000Z');
    const setup = (
      imageKey: string | null,
    ): { prisma: ReturnType<typeof mockDeep<PrismaService>> } => {
      const prisma = mockDeep<PrismaService>();
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation(((
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      prisma.event.findUnique.mockResolvedValue({
        status: 'published',
        startsAt,
        imageKey,
      } as never);
      prisma.uploadedImage.create.mockResolvedValue({ key: 'k-new' } as never);
      return { prisma };
    };
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47]);

    it('locks the event, stores the new image, points the event at it and deletes the old one', async () => {
      const { prisma } = setup('k-old');

      await expect(
        new EventRepository(prisma, premiumOn).replaceImage(
          'e1',
          { contentType: 'image/webp', data: png, small: png },
          () => null,
        ),
      ).resolves.toEqual({ ok: true });

      expect(prisma.$executeRaw).toHaveBeenCalled();
      expect(prisma.uploadedImage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { contentType: 'image/webp', data: png, size: 4, small: png },
        }),
      );
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: { imageKey: 'k-new' },
      });
      expect(prisma.uploadedImage.delete).toHaveBeenCalledWith({
        where: { key: 'k-old' },
      });
    });

    it('null clears the key and deletes the old image', async () => {
      const { prisma } = setup('k-old');

      await new EventRepository(prisma, premiumOn).replaceImage(
        'e1',
        null,
        () => null,
      );

      expect(prisma.uploadedImage.create).not.toHaveBeenCalled();
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: { imageKey: null },
      });
      expect(prisma.uploadedImage.delete).toHaveBeenCalledWith({
        where: { key: 'k-old' },
      });
    });

    it('the first image deletes nothing', async () => {
      const { prisma } = setup(null);

      await new EventRepository(prisma, premiumOn).replaceImage(
        'e1',
        { contentType: 'image/webp', data: png, small: png },
        () => null,
      );

      expect(prisma.uploadedImage.delete).not.toHaveBeenCalled();
    });

    it('a refusal under the lock writes nothing', async () => {
      const { prisma } = setup('k-old');
      const refuse = jest.fn().mockReturnValue({ code: 'EVENT_CANCELLED' });

      await expect(
        new EventRepository(prisma, premiumOn).replaceImage(
          'e1',
          { contentType: 'image/webp', data: png, small: png },
          refuse,
        ),
      ).resolves.toEqual({ ok: false, refusal: { code: 'EVENT_CANCELLED' } });

      expect(refuse).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'published', startsAt }),
      );
      expect(prisma.uploadedImage.create).not.toHaveBeenCalled();
      expect(prisma.event.update).not.toHaveBeenCalled();
      expect(prisma.uploadedImage.delete).not.toHaveBeenCalled();
    });

    it('no such event → null', async () => {
      const { prisma } = setup(null);
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        new EventRepository(prisma, premiumOn).replaceImage(
          'e1',
          null,
          () => null,
        ),
      ).resolves.toBeNull();
    });
  });
});

describe('EventRepository.findViewerParticipations (QA-06)', () => {
  it("reads the viewer's places and requests of the whole page in one query", async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.participation.findMany.mockResolvedValue([
      { eventId: 'e1', status: 'approved' },
      { eventId: 'e2', status: 'pending' },
    ] as never);

    const roles = await new EventRepository(
      prisma,
      premiumOn,
    ).findViewerParticipations(['e1', 'e2', 'e3'], 'u1');

    expect(roles).toEqual(
      new Map([
        ['e1', 'approved'],
        ['e2', 'pending'],
      ]),
    );
    expect(prisma.participation.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.participation.findMany).toHaveBeenCalledWith({
      where: {
        eventId: { in: ['e1', 'e2', 'e3'] },
        userId: 'u1',
        status: { in: ['approved', 'pending'] },
      },
      select: { eventId: true, status: true },
    });
  });

  it('no events, no query', async () => {
    const prisma = mockDeep<PrismaService>();

    await expect(
      new EventRepository(prisma, premiumOn).findViewerParticipations([], 'u1'),
    ).resolves.toEqual(new Map());
    expect(prisma.participation.findMany).not.toHaveBeenCalled();
  });
});

describe('EventRepository: saved events (PO-07, #546)', () => {
  it('saving inserts once: a second save is skipped on the key, not an error', async () => {
    const prisma = mockDeep<PrismaService>();

    await new EventRepository(prisma, premiumOn).saveEvent('e1', 'u1');

    expect(prisma.savedEvent.createMany).toHaveBeenCalledWith({
      data: [{ userId: 'u1', eventId: 'e1' }],
      skipDuplicates: true,
    });
  });

  it('the ids of what the user saved, for the cards’ bookmark (#80)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.savedEvent.findMany.mockResolvedValue([
      { eventId: 'e1' },
      { eventId: 'e2' },
    ] as never);

    const ids = await new EventRepository(prisma, premiumOn).findSavedEventIds(
      'u1',
    );

    expect(ids).toEqual(['e1', 'e2']);
    expect(prisma.savedEvent.findMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      select: { eventId: true },
    });
  });

  it('removing deletes just that user’s bookmark, none is fine too', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.savedEvent.deleteMany.mockResolvedValue({ count: 0 });

    await new EventRepository(prisma, premiumOn).unsaveEvent('e1', 'u1');

    expect(prisma.savedEvent.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', eventId: 'e1' },
    });
  });

  it.each([
    [{ createdAt: new Date() }, true],
    [null, false],
  ])('isEventSaved: %j → %s', async (row, expected) => {
    const prisma = mockDeep<PrismaService>();
    prisma.savedEvent.findUnique.mockResolvedValue(row as never);

    await expect(
      new EventRepository(prisma, premiumOn).isEventSaved('e1', 'u1'),
    ).resolves.toBe(expected);
    expect(prisma.savedEvent.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_eventId: { userId: 'u1', eventId: 'e1' } },
      }),
    );
  });
});

describe('EventRepository.removeParticipant (#60)', () => {
  const setup = (): ReturnType<typeof mockDeep<PrismaService>> => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.event.findUnique.mockResolvedValue({
      status: 'published',
      startsAt: new Date('2026-10-25T16:00:00.000Z'),
    } as never);
    prisma.participation.findUnique.mockResolvedValue({
      status: 'approved',
    } as never);
    return prisma;
  };

  it('locks the event row, then marks the participation removed', async () => {
    const prisma = setup();

    await new EventRepository(prisma, premiumOn).removeParticipant(
      'e1',
      'u5',
      () => ({ ok: true }),
      assignNow,
    );

    expect(prisma.$executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      prisma.participation.findUnique.mock.invocationCallOrder[0]!,
    );
    expect(prisma.participation.update).toHaveBeenCalledWith({
      where: { eventId_userId: { eventId: 'e1', userId: 'u5' } },
      data: { status: 'removed', approvedAt: null },
    });
  });

  it('writes nothing when the rules refuse', async () => {
    const prisma = setup();

    await new EventRepository(prisma, premiumOn).removeParticipant(
      'e1',
      'u5',
      () => ({ ok: false, refusal: 'NOT_APPROVED' }),
      assignNow,
    );

    expect(prisma.participation.update).not.toHaveBeenCalled();
  });
});
