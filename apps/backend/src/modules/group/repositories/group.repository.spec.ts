import { PrismaService } from '@/core/prisma/prisma.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { buildActiveGroupsWhere } from './active-groups-where';
import { GroupRepository } from './group.repository';

describe('GroupRepository', () => {
  describe('deactivateGroup (B-051, B-055)', () => {
    it("cancels the group's upcoming events with the reason, the deactivated ones too (#308); past ones stay; returns the published ones (#463)", async () => {
      const prisma = mockDeep<PrismaService>();
      const at = new Date('2026-11-07T10:00:00.000Z');
      let inTransaction = false;
      const written: string[] = [];
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => {
        inTransaction = true;
        try {
          return await run(prisma);
        } finally {
          inTransaction = false;
        }
      }) as never);
      prisma.group.updateMany.mockImplementation((() => {
        if (inTransaction) written.push('group');
        return Promise.resolve({ count: 1 });
      }) as never);
      prisma.event.updateManyAndReturn.mockImplementation(((args: {
        where: { status: string };
      }) => {
        const { status } = args.where;
        if (inTransaction) written.push(status);
        return Promise.resolve(
          status === 'published'
            ? [{ id: 'e1' }, { id: 'e2' }]
            : [{ id: 'e3' }],
        );
      }) as never);
      prisma.event.findMany.mockResolvedValue([
        { id: 'e3' },
        { id: 'e1' },
        { id: 'e2' },
      ] as never);
      prisma.$executeRaw.mockImplementation(((_: unknown, eventId: string) => {
        if (inTransaction) written.push(`lock ${eventId}`);
        return Promise.resolve(1);
      }) as never);

      prisma.groupMember.findMany.mockResolvedValue([
        { userId: 'u-eva' },
      ] as never);

      await expect(
        new GroupRepository(prisma).deactivateGroup('g1', at),
      ).resolves.toEqual({ cancelled: ['e1', 'e2'], requesters: ['u-eva'] });
      // who waited is read before the requests go, so they can hear it ended (QA-A097)
      expect(prisma.groupMember.findMany).toHaveBeenCalledWith({
        where: { groupId: 'g1', status: 'pending' },
        select: { userId: true },
      });
      expect(
        prisma.groupMember.findMany.mock.invocationCallOrder[0],
      ).toBeLessThan(
        prisma.groupMember.deleteMany.mock.invocationCallOrder[0]!,
      );

      const data = {
        status: 'cancelled',
        cancelReason: 'Skupina už není aktivní',
        cancelledAt: at,
        promotedUntil: null,
      };
      // read and written in one statement: one cancelled meanwhile isn't reported (review #505)
      expect(prisma.event.updateManyAndReturn).toHaveBeenCalledWith({
        where: { groupId: 'g1', startsAt: { gt: at }, status: 'published' },
        data,
        select: { id: true },
      });
      // hidden by the superadmin: cancelled too, nobody told (only the admin sees its page)
      expect(prisma.event.updateManyAndReturn).toHaveBeenCalledWith({
        where: { groupId: 'g1', startsAt: { gt: at }, status: 'hidden' },
        data,
        select: { id: true },
      });
      // only an active group (#463)
      expect(prisma.group.updateMany).toHaveBeenCalledWith({
        where: { id: 'g1', status: 'active' },
        data: { status: 'inactive', deactivatedAt: at },
      });
      // the events in id order before the bulk update, so a block of their organizer waits
      // instead of deadlocking (ADR 0001)
      expect(written).toEqual([
        'group',
        'lock e1',
        'lock e2',
        'lock e3',
        'published',
        'hidden',
      ]);
      // the published events give their running topping and promotion back, in the same
      // transaction; the hidden ones don't, as when an organizer is blocked
      expect(prisma.topping.updateMany).toHaveBeenCalledWith({
        where: {
          eventId: { in: ['e1', 'e2'] },
          refundedAt: null,
          endsAt: { gt: at },
        },
        data: { refundedAt: at },
      });
      expect(prisma.eventPromotion.updateMany).toHaveBeenCalledWith({
        where: {
          eventId: { in: ['e1', 'e2'] },
          refundedAt: null,
          endsAt: { gt: at },
        },
        data: { refundedAt: at },
      });
    });

    // two admins at the same moment (#463): the second one writes and reports nothing
    it('a group that is not active any more: null, nothing else written', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      prisma.group.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        new GroupRepository(prisma).deactivateGroup(
          'g1',
          new Date('2026-11-07T10:00:00.000Z'),
        ),
      ).resolves.toBeNull();

      expect(prisma.groupMember.deleteMany).not.toHaveBeenCalled();
      expect(prisma.event.updateManyAndReturn).not.toHaveBeenCalled();
      expect(prisma.event.updateMany).not.toHaveBeenCalled();
      expect(prisma.topping.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('transferAdmin (#466)', () => {
    const inTransaction = (
      prisma: ReturnType<typeof mockDeep<PrismaService>>,
    ): void => {
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
    };

    it('the member becomes an admin and the giver a member, under the group lock', async () => {
      const prisma = mockDeep<PrismaService>();
      inTransaction(prisma);
      prisma.groupMember.updateMany.mockResolvedValue({ count: 1 });
      prisma.event.findMany.mockResolvedValue([
        { id: 'e2' },
        { id: 'e1' },
      ] as never);

      await expect(
        new GroupRepository(prisma).transferAdmin('g1', 'u-petra', 'u-jakub'),
      ).resolves.toBe(true);

      // the group, then its events in id order (ADR 0001)
      expect(prisma.$executeRaw.mock.calls.map(([, id]) => id)).toEqual([
        'g1',
        'e1',
        'e2',
      ]);
      expect(prisma.groupMember.updateMany).toHaveBeenCalledWith({
        where: {
          groupId: 'g1',
          userId: 'u-jakub',
          status: 'active',
          role: 'member',
        },
        data: { role: 'admin' },
      });
      expect(prisma.groupMember.updateMany).toHaveBeenCalledWith({
        where: {
          groupId: 'g1',
          userId: 'u-petra',
          status: 'active',
          role: 'admin',
        },
        data: { role: 'member' },
      });
      // review #509: the giver's upcoming group events go to the new admin
      expect(prisma.event.updateMany).toHaveBeenCalledWith({
        where: {
          groupId: 'g1',
          organizerUserId: 'u-petra',
          status: { in: ['published', 'hidden'] },
          startsAt: { gt: expect.any(Date) },
        },
        data: { organizerUserId: 'u-jakub' },
      });
    });

    it('either side changed meanwhile: false, the transaction rolls back', async () => {
      const prisma = mockDeep<PrismaService>();
      inTransaction(prisma);
      prisma.groupMember.updateMany
        .mockResolvedValueOnce({ count: 0 })
        .mockResolvedValueOnce({ count: 1 });

      await expect(
        new GroupRepository(prisma).transferAdmin('g1', 'u-petra', 'u-jakub'),
      ).resolves.toBe(false);
      expect(prisma.event.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('updateGroup', () => {
    const inTransaction = (): ReturnType<typeof mockDeep<PrismaService>> => {
      const prisma = mockDeep<PrismaService>();
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      return prisma;
    };

    it('a group made public lets the waiting requests in and says who (QA-A094)', async () => {
      const prisma = inTransaction();
      prisma.group.updateMany.mockResolvedValue({ count: 1 });
      prisma.groupMember.updateManyAndReturn.mockResolvedValue([
        { userId: 'u-jakub' },
      ] as never);

      await expect(
        new GroupRepository(prisma).updateGroup(
          'g1',
          { type: 'public' },
          { approvePending: true },
        ),
      ).resolves.toEqual(['u-jakub']);

      expect(prisma.group.updateMany).toHaveBeenCalledWith({
        where: { id: 'g1' },
        data: { type: 'public' },
      });
      expect(prisma.groupMember.updateManyAndReturn).toHaveBeenCalledWith({
        where: { groupId: 'g1', status: 'pending' },
        data: { status: 'active' },
        select: { userId: true },
      });
    });

    it('any other change touches no request', async () => {
      const prisma = inTransaction();
      prisma.group.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        new GroupRepository(prisma).updateGroup('g1', { name: 'Deskovky' }),
      ).resolves.toEqual([]);
      expect(prisma.groupMember.updateManyAndReturn).not.toHaveBeenCalled();
    });
    it('saved since the form was opened: null, nothing written, nobody let in (QA-A434)', async () => {
      const prisma = inTransaction();
      prisma.group.updateMany.mockResolvedValue({ count: 0 });
      const opened = new Date('2026-12-06T10:00:00.000Z');

      await expect(
        new GroupRepository(prisma).updateGroup(
          'g1',
          { type: 'public' },
          { approvePending: true, expectedUpdatedAt: opened },
        ),
      ).resolves.toBeNull();
      expect(prisma.group.updateMany).toHaveBeenCalledWith({
        where: { id: 'g1', updatedAt: opened },
        data: { type: 'public' },
      });
      expect(prisma.groupMember.updateManyAndReturn).not.toHaveBeenCalled();
    });
  });

  describe('leaveGroup (#266)', () => {
    it("removes the membership and withdraws the places on the group's members-only events in one transaction", async () => {
      const prisma = mockDeep<PrismaService>();
      const at = new Date('2026-11-19T10:00:00.000Z');
      let inTransaction = false;
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => {
        inTransaction = true;
        try {
          return await run(prisma);
        } finally {
          inTransaction = false;
        }
      }) as never);
      const written: string[] = [];
      prisma.groupMember.deleteMany.mockImplementation((() => {
        if (inTransaction) written.push('membership');
        return Promise.resolve({ count: 1 });
      }) as never);
      prisma.event.findMany.mockResolvedValue([
        { id: 'e1', status: 'published' },
      ] as never);
      prisma.participation.findMany.mockResolvedValue([
        { eventId: 'e1' },
      ] as never);
      prisma.participation.updateMany.mockImplementation((() => {
        if (inTransaction) written.push('participations');
      }) as never);

      // the events whose organizers hear of the freed place (#398)
      await expect(
        new GroupRepository(prisma).leaveGroup('g1', 'u-jakub', at),
      ).resolves.toEqual([{ eventId: 'e1', assigned: [] }]);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(written).toEqual(['membership', 'participations']);
      expect(prisma.groupMember.deleteMany).toHaveBeenCalledWith({
        where: {
          groupId: 'g1',
          userId: 'u-jakub',
          status: { in: ['active', 'pending'] },
        },
      });
      // a withdrawn request no longer lights the admins' bells, the row stays (QA-A256)
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: {
          type: 'group_join_request',
          targetType: 'group',
          targetId: 'g1',
          actorId: 'u-jakub',
          readAt: null,
        },
        data: { readAt: at },
      });
      expect(prisma.participation.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'u-jakub',
          eventId: { in: ['e1'] },
          status: { in: ['approved', 'pending'] },
        },
        data: { status: 'withdrawn', approvedAt: null },
      });
    });
  });

  describe('leaveGroup against a block at the same moment (QA-A073)', () => {
    it('a member an admin blocked meanwhile stays blocked, nothing is freed', async () => {
      const prisma = mockDeep<PrismaService>();
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      // the row is `blocked` now, the status condition leaves it alone
      prisma.groupMember.deleteMany.mockResolvedValue({ count: 0 });

      await expect(
        new GroupRepository(prisma).leaveGroup('g1', 'u-jakub', new Date()),
      ).resolves.toEqual([]);

      const [args] = prisma.groupMember.deleteMany.mock.calls[0];
      expect(args?.where?.status).toEqual({ in: ['active', 'pending'] });
      expect(prisma.participation.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('leaveGroup against a rejection at the same moment (S-3, review #400)', () => {
    it('a request rejected already ends without a 500 and frees nothing', async () => {
      const prisma = mockDeep<PrismaService>();
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      prisma.groupMember.deleteMany.mockResolvedValue({ count: 0 });

      await expect(
        new GroupRepository(prisma).leaveGroup(
          'g1',
          'u-jakub',
          new Date('2026-11-22T10:00:00.000Z'),
        ),
      ).resolves.toEqual([]);
      expect(prisma.participation.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('leaveGroup of two admins at once (#594, BE-1)', () => {
    const setup = (
      own: { role: 'admin' | 'member'; status: 'active' | 'pending' } | null,
      otherAdmins: number,
    ): ReturnType<typeof mockDeep<PrismaService>> => {
      const prisma = mockDeep<PrismaService>();
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      prisma.groupMember.findUnique.mockResolvedValue(own as never);
      prisma.groupMember.count.mockResolvedValue(otherAdmins);
      prisma.groupMember.deleteMany.mockResolvedValue({ count: 1 });
      // no members-only events upcoming: nothing to withdraw from
      prisma.event.findMany.mockResolvedValue([]);
      return prisma;
    };
    const leave = (
      prisma: ReturnType<typeof mockDeep<PrismaService>>,
    ): ReturnType<GroupRepository['leaveGroup']> =>
      new GroupRepository(prisma).leaveGroup(
        'g1',
        'u-petra',
        new Date('2026-12-05T10:00:00.000Z'),
      );

    it('takes the group lock before it counts, and counts the other active admins', async () => {
      const prisma = setup({ role: 'admin', status: 'active' }, 1);

      await leave(prisma);

      expect(prisma.$executeRaw).toHaveBeenCalled();
      expect(prisma.$executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
        prisma.groupMember.count.mock.invocationCallOrder[0]!,
      );
      expect(prisma.groupMember.count).toHaveBeenCalledWith({
        where: {
          groupId: 'g1',
          role: 'admin',
          status: 'active',
          userId: { not: 'u-petra' },
        },
      });
      expect(prisma.groupMember.deleteMany).toHaveBeenCalled();
    });

    it('the other admin got out first: this one is the last, null and nothing written', async () => {
      const prisma = setup({ role: 'admin', status: 'active' }, 0);

      await expect(leave(prisma)).resolves.toBeNull();

      expect(prisma.groupMember.deleteMany).not.toHaveBeenCalled();
      expect(prisma.participation.updateMany).not.toHaveBeenCalled();
    });

    it.each([
      [{ role: 'member', status: 'active' } as const],
      [{ role: 'member', status: 'pending' } as const],
      [null],
    ])('%j needs no admin left: no count, it leaves', async (own) => {
      const prisma = setup(own, 0);

      await expect(leave(prisma)).resolves.toEqual([]);

      expect(prisma.groupMember.count).not.toHaveBeenCalled();
      expect(prisma.groupMember.deleteMany).toHaveBeenCalled();
    });
  });

  describe('createMembership (#175)', () => {
    it('a request keeps its message', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.groupMember.createMany.mockResolvedValue({ count: 1 });

      await new GroupRepository(prisma).createMembership(
        'g1',
        'u1',
        'pending',
        'Ahoj',
      );

      expect(prisma.groupMember.createMany).toHaveBeenCalledWith({
        data: {
          groupId: 'g1',
          userId: 'u1',
          role: 'member',
          status: 'pending',
          message: 'Ahoj',
        },
        skipDuplicates: true,
      });
    });

    it('joining a public group at once keeps none', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.groupMember.createMany.mockResolvedValue({ count: 1 });

      await new GroupRepository(prisma).createMembership(
        'g1',
        'u1',
        'active',
        'Ahoj',
      );

      expect(prisma.groupMember.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'active', message: null }),
        }),
      );
    });
  });

  describe('races on a membership (S-3, #226)', () => {
    it('a second „Přidat se“ hits the unique key without an error and says so', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.groupMember.createMany.mockResolvedValue({ count: 0 });

      await expect(
        new GroupRepository(prisma).createMembership('g1', 'u1', 'active'),
      ).resolves.toBe(false);
    });

    it('approving writes only a request that still waits', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.groupMember.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        new GroupRepository(prisma).approveRequest('g1', 'u1'),
      ).resolves.toBe(false);
      expect(prisma.groupMember.updateMany).toHaveBeenCalledWith({
        where: { groupId: 'g1', userId: 'u1', status: 'pending' },
        data: { status: 'active' },
      });
    });

    it('rejecting removes only a request that still waits, never a member', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.groupMember.deleteMany.mockResolvedValue({ count: 1 });

      await expect(
        new GroupRepository(prisma).rejectRequest('g1', 'u1'),
      ).resolves.toBe(true);
      expect(prisma.groupMember.deleteMany).toHaveBeenCalledWith({
        where: { groupId: 'g1', userId: 'u1', status: 'pending' },
      });
      expect(prisma.groupMember.delete).not.toHaveBeenCalled();
    });
  });

  describe('findMembers (#175)', () => {
    it('a request comes with its message, a member without the old one', async () => {
      const prisma = mockDeep<PrismaService>();
      const at = new Date('2026-10-24T10:00:00.000Z');
      prisma.groupMember.findMany.mockResolvedValue([
        {
          role: 'member',
          status: 'pending',
          createdAt: at,
          message: 'Ahoj, hraju rád.',
          joinedVia: 'link',
          user: { id: 'u-jakub', name: 'Jakub Král' },
        },
        {
          role: 'member',
          status: 'active',
          createdAt: at,
          message: 'Stará zpráva z žádosti',
          joinedVia: 'email',
          user: { id: 'u-petr', name: 'Petr Holub' },
        },
      ] as never);

      await expect(
        new GroupRepository(prisma).findMembers('g1'),
      ).resolves.toEqual({
        requests: [
          {
            userId: 'u-jakub',
            name: 'Jakub Král',
            role: 'member',
            since: at,
            message: 'Ahoj, hraju rád.',
            // #352: only an active member's way in is told
            joinedVia: null,
          },
        ],
        members: [
          {
            userId: 'u-petr',
            name: 'Petr Holub',
            role: 'member',
            since: at,
            message: null,
            joinedVia: 'email',
          },
        ],
        blocked: [],
      });
    });

    it('blocked users (#63), the newest block first, since when they were blocked', async () => {
      const prisma = mockDeep<PrismaService>();
      const joined = new Date('2026-10-01T10:00:00.000Z');
      const earlier = new Date('2026-12-01T10:00:00.000Z');
      const later = new Date('2026-12-03T10:00:00.000Z');
      prisma.groupMember.findMany.mockResolvedValue([
        {
          role: 'member',
          status: 'blocked',
          createdAt: joined,
          updatedAt: earlier,
          message: null,
          user: { id: 'u-a', name: 'Alena' },
        },
        {
          role: 'member',
          status: 'blocked',
          createdAt: joined,
          updatedAt: later,
          message: null,
          user: { id: 'u-b', name: 'Bořek' },
        },
      ] as never);

      const members = await new GroupRepository(prisma).findMembers('g1');

      expect(
        members.blocked.map((entry) => [entry.userId, entry.since]),
      ).toEqual([
        ['u-b', later],
        ['u-a', earlier],
      ]);
      expect(members.members).toEqual([]);
      expect(members.requests).toEqual([]);
    });
  });

  describe('removeMember, blockMember, unblockMember (#63)', () => {
    const at = new Date('2026-12-04T10:00:00.000Z');
    const setup = (count: number) => {
      const prisma = mockDeep<PrismaService>();
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation((async (
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      prisma.groupMember.deleteMany.mockResolvedValue({ count });
      prisma.groupMember.updateMany.mockResolvedValue({ count });
      prisma.event.findMany.mockResolvedValue([]);
      return { prisma, repository: new GroupRepository(prisma) };
    };

    it('removes only an active member, then their members-only places (#266)', async () => {
      const { prisma, repository } = setup(1);

      await expect(
        repository.removeMember('g1', 'u-jakub', at),
      ).resolves.toEqual([]);

      expect(prisma.groupMember.deleteMany).toHaveBeenCalledWith({
        where: {
          groupId: 'g1',
          userId: 'u-jakub',
          status: 'active',
          role: 'member',
        },
      });
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              expect.objectContaining({ visibility: 'members' }),
              expect.objectContaining({ visibility: 'members' }),
            ],
          },
        }),
      );
    });

    it('blocks only an active member or a request, then every upcoming event of the group', async () => {
      const { prisma, repository } = setup(1);

      await expect(
        repository.blockMember('g1', 'u-jakub', at),
      ).resolves.toEqual([]);

      expect(prisma.groupMember.updateMany).toHaveBeenCalledWith({
        where: {
          groupId: 'g1',
          userId: 'u-jakub',
          status: { in: ['active', 'pending'] },
          role: 'member',
        },
        data: { status: 'blocked', message: null },
      });
      const held = prisma.event.findMany.mock.calls[0]![0]!.where!.OR!;
      expect(held).toHaveLength(2);
      for (const where of held) {
        expect(where).not.toHaveProperty('visibility');
        expect(where).toMatchObject({ groupId: 'g1', startsAt: { gt: at } });
      }
    });

    it('changed meanwhile (S-3): null, and no event is touched', async () => {
      const { prisma, repository } = setup(0);

      await expect(
        repository.removeMember('g1', 'u-jakub', at),
      ).resolves.toBeNull();
      await expect(
        repository.blockMember('g1', 'u-jakub', at),
      ).resolves.toBeNull();
      expect(prisma.event.findMany).not.toHaveBeenCalled();
      expect(prisma.participation.updateMany).not.toHaveBeenCalled();
    });

    it('unblocking removes only a blocked row', async () => {
      const { prisma, repository } = setup(1);

      await expect(repository.unblockMember('g1', 'u-jakub')).resolves.toBe(
        true,
      );
      expect(prisma.groupMember.deleteMany).toHaveBeenCalledWith({
        where: { groupId: 'g1', userId: 'u-jakub', status: 'blocked' },
      });
    });
  });
});

describe('GroupRepository: the request message stays with the admins (#175)', () => {
  it('the list, the group page and Moje skupiny never load it', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findMany.mockResolvedValue([]);
    prisma.group.findUnique.mockResolvedValue(null);
    prisma.groupMember.findUnique.mockResolvedValue(null);
    const repository = new GroupRepository(prisma);

    await repository.findActiveGroups({ filters: {}, limit: 10 });
    await repository.findMyGroups('u1');
    await repository.findGroupById('g1', 'u1');
    await repository.findMembership('g1', 'u1');

    expect(
      JSON.stringify([
        prisma.group.findMany.mock.calls,
        prisma.group.findUnique.mock.calls,
        prisma.groupMember.findUnique.mock.calls,
      ]),
    ).not.toContain('message');
  });

  describe('findMyGroups (#304)', () => {
    it('asks for no counts when I run no group', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.group.findMany.mockResolvedValue([] as never);

      await new GroupRepository(prisma).findMyGroups('u1');

      expect(prisma.groupMember.groupBy).not.toHaveBeenCalled();
    });

    const row = (id: string, members: object[]): object => ({
      id,
      name: `Skupina ${id}`,
      type: 'closed',
      activity: {
        id: 'a1',
        slug: 'volejbal',
        name: 'Volejbal',
        category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'ball' },
      },
      locality: { id: 'l1', slug: 'praha-7', name: 'Praha 7' },
      _count: { members: 6 },
      members,
    });

    it('counts the requests waiting in a group I run, none in a group I am only in', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.group.findMany.mockResolvedValue([
        row('g-admin', [{ role: 'admin', status: 'active' }]),
        row('g-member', [{ role: 'member', status: 'active' }]),
        row('g-asked', [{ role: 'member', status: 'pending' }]),
      ] as never);
      // groupBy's generic overloads are too deep for jest-mock-extended's types
      const groupBy = prisma.groupMember.groupBy as unknown as jest.Mock;
      groupBy.mockResolvedValue([
        { groupId: 'g-admin', _count: { _all: 1 } },
      ] as never);

      const groups = await new GroupRepository(prisma).findMyGroups('u1');

      // counted by the database, and only in the groups I run
      expect(prisma.groupMember.groupBy).toHaveBeenCalledWith({
        by: ['groupId'],
        where: { groupId: { in: ['g-admin'] }, status: 'pending' },
        _count: { _all: true },
      });

      expect(
        groups.map(({ id, membership, pendingRequests }) => ({
          id,
          membership,
          pendingRequests,
        })),
      ).toEqual([
        {
          id: 'g-admin',
          membership: { role: 'admin', status: 'active' },
          pendingRequests: 1,
        },
        {
          id: 'g-member',
          membership: { role: 'member', status: 'active' },
          pendingRequests: null,
        },
        {
          id: 'g-asked',
          membership: { role: 'member', status: 'pending' },
          pendingRequests: null,
        },
      ]);
    });
  });

  describe('findRecruitingGroups (#182)', () => {
    const now = new Date('2026-11-07T10:00:00.000Z');
    const row = (id: string, events: { startsAt: Date }[]): object => ({
      id,
      name: `Skupina ${id}`,
      type: 'closed',
      activity: {
        id: 'a1',
        slug: 'volejbal',
        name: 'Volejbal',
        category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'ball' },
      },
      locality: { id: 'l1', slug: 'praha-3', name: 'Praha 3' },
      _count: { members: 4 },
      events,
    });

    it('asks for the next upcoming event and returns its start with the summary', async () => {
      const prisma = mockDeep<PrismaService>();
      const next = new Date('2026-11-08T16:00:00.000Z');
      prisma.group.findMany.mockResolvedValue([
        row('g1', [{ startsAt: next }]),
        row('g2', []),
      ] as never);

      const groups = await new GroupRepository(prisma).findRecruitingGroups({
        localityId: 'l-praha',
        viewerId: 'u1',
        now,
        limit: 50,
      });

      expect(groups).toEqual([
        expect.objectContaining({
          id: 'g1',
          memberCount: 4,
          nextEventAt: next,
        }),
      ]);
      const args = prisma.group.findMany.mock.calls[0][0];
      expect(args?.include?.events).toEqual({
        where: { status: 'published', startsAt: { gt: now } },
        select: { startsAt: true },
        orderBy: { startsAt: 'asc' },
        take: 1,
      });
      expect(args?.take).toBe(50);
      // no member names nor anything else about people
      expect(JSON.stringify(args?.include)).not.toMatch(/user/);
    });
  });

  describe('createAnnouncement (#194)', () => {
    const since = new Date('2026-11-07T23:00:00.000Z');
    const input = { subject: 'Pauza', body: 'Přes svátky se nehraje.' };
    const created = {
      id: 'an1',
      ...input,
      createdAt: since,
      sender: { id: 'u1', name: 'Petra' },
    };

    const setup = (state: {
      status: 'active' | 'inactive';
      sentToday: number;
    }): ReturnType<typeof mockDeep<PrismaService>> => {
      const prisma = mockDeep<PrismaService>();
      // the callback form: the mock itself stands in for the transaction client
      prisma.$transaction.mockImplementation(((
        run: (tx: typeof prisma) => unknown,
      ) => run(prisma)) as never);
      prisma.group.findUniqueOrThrow.mockResolvedValue({
        status: state.status,
      } as never);
      prisma.groupAnnouncement.count.mockResolvedValue(state.sentToday);
      prisma.groupAnnouncement.create.mockResolvedValue(created as never);
      return prisma;
    };

    it("locks the group, counts today's and writes when the decision allows", async () => {
      const prisma = setup({ status: 'active', sentToday: 9 });
      const decide = jest.fn().mockReturnValue({ ok: true });

      await expect(
        new GroupRepository(prisma).createAnnouncement(
          'g1',
          'u1',
          input,
          since,
          decide,
        ),
      ).resolves.toEqual({ ok: true, announcement: created });
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prisma.groupAnnouncement.count).toHaveBeenCalledWith({
        where: { groupId: 'g1', createdAt: { gte: since } },
      });
      expect(decide).toHaveBeenCalledWith({
        groupStatus: 'active',
        sentToday: 9,
      });
      expect(prisma.groupAnnouncement.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { groupId: 'g1', senderId: 'u1', ...input },
        }),
      );
    });

    it('writes nothing when the decision refuses', async () => {
      const prisma = setup({ status: 'active', sentToday: 10 });

      await expect(
        new GroupRepository(prisma).createAnnouncement(
          'g1',
          'u1',
          input,
          since,
          () => ({ ok: false, refusal: 'ANNOUNCEMENT_LIMIT' }),
        ),
      ).resolves.toEqual({ ok: false, refusal: 'ANNOUNCEMENT_LIMIT' });
      expect(prisma.groupAnnouncement.create).not.toHaveBeenCalled();
    });
  });
});

describe('GroupRepository: findGroupById admins (#289)', () => {
  it("are the admins' users, so their id is the one their public profile has", async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findUnique.mockResolvedValue({
      id: 'g1',
      name: 'Deskovky Vinohrady',
      type: 'public',
      description: null,
      status: 'active',
      activity: {
        id: 'a1',
        slug: 'deskove-hry',
        name: 'Deskové hry',
        category: { id: 'c1', slug: 'hry', name: 'Hry', icon: 'dices' },
      },
      locality: { id: 'l1', slug: 'praha-2', name: 'Praha 2' },
      _count: { members: 2 },
      // a membership row has an id of its own; the profile needs the user's
      members: [
        {
          id: 'membership-1',
          user: { id: 'u1', name: 'Petra Nováková', nickname: 'Petra N.' },
        },
      ],
    } as never);

    const group = await new GroupRepository(prisma).findGroupById('g1');

    expect(group?.admins).toEqual([
      { id: 'u1', name: 'Petra Nováková', nickname: 'Petra N.' },
    ]);
    expect(prisma.group.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          members: expect.objectContaining({
            where: { role: 'admin', status: 'active' },
            select: {
              user: { select: { id: true, name: true, nickname: true } },
            },
          }),
        }),
      }),
    );
  });

  describe('replaceImage (#77)', () => {
    const setup = (
      group: { status: string; imageKey: string | null } | null,
    ): ReturnType<typeof mockDeep<PrismaService>> => {
      const prisma = mockDeep<PrismaService>();
      // the transaction client is the same mock
      prisma.$transaction.mockImplementation(((
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      prisma.group.findUnique.mockResolvedValue(group as never);
      prisma.uploadedImage.create.mockResolvedValue({ key: 'k-new' } as never);
      return prisma;
    };
    const png = {
      contentType: 'image/webp' as const,
      data: Uint8Array.from([1]),
      small: Uint8Array.from([1]),
    };

    it('locks the group, stores the new photo, points the group at it, deletes the old one', async () => {
      const prisma = setup({ status: 'active', imageKey: 'k-old' });

      await expect(
        new GroupRepository(prisma).replaceImage('g1', png),
      ).resolves.toBe('ok');

      expect(prisma.$executeRaw).toHaveBeenCalled();
      expect(prisma.group.update).toHaveBeenCalledWith({
        where: { id: 'g1' },
        data: { imageKey: 'k-new' },
      });
      expect(prisma.uploadedImage.delete).toHaveBeenCalledWith({
        where: { key: 'k-old' },
      });
    });

    it('null clears the key', async () => {
      const prisma = setup({ status: 'active', imageKey: 'k-old' });

      await new GroupRepository(prisma).replaceImage('g1', null);

      expect(prisma.uploadedImage.create).not.toHaveBeenCalled();
      expect(prisma.group.update).toHaveBeenCalledWith({
        where: { id: 'g1' },
        data: { imageKey: null },
      });
    });

    it('a group deactivated meanwhile keeps its photo', async () => {
      const prisma = setup({ status: 'inactive', imageKey: 'k-old' });

      await expect(
        new GroupRepository(prisma).replaceImage('g1', png),
      ).resolves.toBe('inactive');
      expect(prisma.group.update).not.toHaveBeenCalled();
      expect(prisma.uploadedImage.delete).not.toHaveBeenCalled();
    });

    it('no such group → null', async () => {
      const prisma = setup(null);

      await expect(
        new GroupRepository(prisma).replaceImage('g1', null),
      ).resolves.toBeNull();
    });
  });
});

describe('GroupRepository: findActiveGroups in Czech order (#370)', () => {
  const row = (id: string, name: string): object => ({
    id,
    name,
    type: 'public',
    activity: {
      id: 'a1',
      slug: 'volejbal',
      name: 'Volejbal',
      category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'ball' },
    },
    locality: { id: 'l1', slug: 'praha-7', name: 'Praha 7' },
    _count: { members: 3 },
  });

  it('orders by the Czech alphabet and cuts the list off in that order', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findMany
      .mockResolvedValueOnce([
        { id: 'z', name: 'Zlínští deskovkáři' },
        { id: 's', name: 'Šachisti z Ústí nad Labem' },
        { id: 'br', name: 'Brněnští volejbalisti' },
        { id: 'be', name: 'Běžci od Boleváku' },
      ] as never)
      // the second query answers in the database's order, not the list's
      .mockResolvedValueOnce([
        row('s', 'Šachisti z Ústí nad Labem'),
        row('br', 'Brněnští volejbalisti'),
        row('be', 'Běžci od Boleváku'),
      ] as never);

    const groups = await new GroupRepository(prisma).findActiveGroups({
      filters: {},
      limit: 3,
    });

    expect(groups.map(({ name }) => name)).toEqual([
      'Běžci od Boleváku',
      'Brněnští volejbalisti',
      'Šachisti z Ústí nad Labem',
    ]);
    // „Zlínští“ is past the limit, so it isn't loaded
    expect(prisma.group.findMany.mock.calls[1]?.[0]?.where).toEqual({
      id: { in: ['be', 'br', 's'] },
    });
  });

  it('loads nothing more when no group matches', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findMany.mockResolvedValueOnce([] as never);

    await expect(
      new GroupRepository(prisma).findActiveGroups({ filters: {}, limit: 3 }),
    ).resolves.toEqual([]);
    expect(prisma.group.findMany).toHaveBeenCalledTimes(1);
  });

  it('the search (#535) keeps groups with every word in the name or the description', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findMany
      .mockResolvedValueOnce([
        { id: 'v', name: 'Volejbal Sokol Vinohrady', description: null },
        { id: 'd', name: 'Deskovky', description: 'Hrajeme na VINOHRADECH.' },
        {
          id: 'l',
          name: 'Běžci z Letné',
          description: 'Okruh Letenskou plání',
        },
      ] as never)
      .mockResolvedValueOnce([
        row('v', 'Volejbal Sokol Vinohrady'),
        row('d', 'Deskovky'),
      ] as never);

    const groups = await new GroupRepository(prisma).findActiveGroups({
      filters: { q: 'vinohrad' },
      limit: 10,
    });

    expect(groups.map(({ id }) => id)).toEqual(['d', 'v']);
    expect(prisma.group.findMany.mock.calls[0]?.[0]?.select).toEqual({
      id: true,
      name: true,
      description: true,
      // its activity's names too, as an event's on /akce (QA-A271)
      activity: { select: { name: true, keywords: true } },
    });
  });

  it('the limit cuts the matching groups, not the candidates (#535)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findMany
      .mockResolvedValueOnce([
        { id: 'a', name: 'Aerobik Letná', description: null },
        { id: 'b', name: 'Běžci Letná', description: null },
        { id: 'v', name: 'Volejbal Vinohrady', description: null },
      ] as never)
      .mockResolvedValueOnce([row('v', 'Volejbal Vinohrady')] as never);

    const groups = await new GroupRepository(prisma).findActiveGroups({
      filters: { q: 'vinohrady' },
      limit: 2,
    });

    // without the search first, the limit would keep „Aerobik“ and „Běžci“ and lose it
    expect(groups.map(({ id }) => id)).toEqual(['v']);
    expect(prisma.group.findMany.mock.calls[1]?.[0]?.where).toEqual({
      id: { in: ['v'] },
    });
  });

  it('without a search it reads no descriptions', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findMany.mockResolvedValueOnce([] as never);

    await new GroupRepository(prisma).findActiveGroups({
      filters: { q: '  ' },
      limit: 3,
    });

    expect(prisma.group.findMany.mock.calls[0]?.[0]?.select).toEqual({
      id: true,
      name: true,
      description: false,
      activity: false,
    });
  });
});

describe('GroupRepository.findViewerMemberships (QA-05)', () => {
  it("reads the viewer's memberships of the whole list in one query, without the request message", async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.groupMember.findMany.mockResolvedValue([
      { groupId: 'g1', role: 'admin', status: 'active' },
      { groupId: 'g2', role: 'member', status: 'pending' },
    ] as never);

    const memberships = await new GroupRepository(prisma).findViewerMemberships(
      ['g1', 'g2', 'g3'],
      'u1',
    );

    expect(memberships).toEqual(
      new Map([
        ['g1', { role: 'admin', status: 'active' }],
        ['g2', { role: 'member', status: 'pending' }],
      ]),
    );
    expect(prisma.groupMember.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.groupMember.findMany).toHaveBeenCalledWith({
      where: { groupId: { in: ['g1', 'g2', 'g3'] }, userId: 'u1' },
      select: { groupId: true, role: true, status: true },
    });
  });

  it('no groups, no query', async () => {
    const prisma = mockDeep<PrismaService>();

    await expect(
      new GroupRepository(prisma).findViewerMemberships([], 'u1'),
    ).resolves.toEqual(new Map());
    expect(prisma.groupMember.findMany).not.toHaveBeenCalled();
  });
});

describe('GroupRepository: findSimilarGroups (#361)', () => {
  const place = { lat: 50.1, lng: 14.4 };
  const row = (id: string, name: string): object => ({
    id,
    name,
    type: 'public',
    activity: {
      id: 'a1',
      slug: 'volejbal',
      name: 'Volejbal',
      category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'ball' },
    },
    locality: { id: 'l1', slug: 'praha-7', name: 'Praha 7' },
    _count: { members: 3 },
  });

  it('looks among the catalog’s groups of the same activity, never the group itself', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findUnique.mockResolvedValue({
      id: 'g1',
      activityId: 'a1',
      localityId: 'l1',
      locality: place,
    } as never);
    prisma.group.findMany.mockResolvedValueOnce([] as never);

    await expect(
      new GroupRepository(prisma).findSimilarGroups('g1'),
    ).resolves.toEqual([]);

    expect(prisma.group.findMany.mock.calls[0]?.[0]?.where).toEqual({
      AND: [
        buildActiveGroupsWhere({ activityIds: ['a1'] }),
        { id: { not: 'g1' } },
      ],
    });
  });

  it('the same locality first, loaded in that order', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findUnique.mockResolvedValue({
      id: 'g1',
      activityId: 'a1',
      localityId: 'l1',
      locality: place,
    } as never);
    prisma.group.findMany
      .mockResolvedValueOnce([
        {
          id: 'daleko',
          name: 'A',
          localityId: 'l9',
          locality: { lat: 49.2, lng: 16.6 },
        },
        { id: 'tady', name: 'B', localityId: 'l1', locality: place },
      ] as never)
      .mockResolvedValueOnce([row('daleko', 'A'), row('tady', 'B')] as never);

    const groups = await new GroupRepository(prisma).findSimilarGroups('g1');

    expect(groups?.map(({ id }) => id)).toEqual(['tady', 'daleko']);
  });

  it('an unknown group → null', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.group.findUnique.mockResolvedValue(null);

    await expect(
      new GroupRepository(prisma).findSimilarGroups('nope'),
    ).resolves.toBeNull();
    expect(prisma.group.findMany).not.toHaveBeenCalled();
  });
});

describe('GroupRepository: findRating (#98)', () => {
  const setup = (
    sum: number | null,
    count: number,
  ): { prisma: DeepMockProxy<PrismaService>; repository: GroupRepository } => {
    const prisma = mockDeep<PrismaService>();
    prisma.rating.aggregate.mockResolvedValue({
      _sum: { organizerStars: sum },
      _count: { _all: count },
    } as never);
    return { prisma, repository: new GroupRepository(prisma) };
  };

  it("averages what participants gave the organizer at all the group's events, members-only ones too", async () => {
    const { prisma, repository } = setup(51, 11);

    await expect(repository.findRating('g1')).resolves.toEqual({
      average: 4.6,
      count: 11,
    });
    const [query] = prisma.rating.aggregate.mock.calls[0]!;
    expect(query.where).toEqual({
      deletedAt: null,
      event: {
        status: { notIn: ['hidden', 'deleted'] },
        OR: [
          { groupId: null, organizerUserId: { in: [] } },
          { groupId: { in: ['g1'] } },
        ],
      },
    });
  });

  it('no ratings: a null average, never 0', async () => {
    await expect(setup(null, 0).repository.findRating('g1')).resolves.toEqual({
      average: null,
      count: 0,
    });
  });
});
