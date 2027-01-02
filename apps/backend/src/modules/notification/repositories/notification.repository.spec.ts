import { PrismaService } from '@/core/prisma/prisma.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { NotificationRepository } from './notification.repository';

const deliverable = { blockedAt: null, deletedAt: null };

describe('NotificationRepository', () => {
  describe('findEvent', () => {
    it('gives what the e-mails say, with the approved count and the organizer’s id', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findUnique.mockResolvedValue({
        id: 'e1',
        title: 'Deskovky ve středu',
        startsAt: new Date('2026-11-11T17:00:00.000Z'),
        endsAt: null,
        address: 'Herna Karlín',
        cancelReason: null,
        maxParticipants: 6,
        organizerUserId: 'u1',
        _count: { participations: 3 },
      } as never);

      await expect(
        new NotificationRepository(prisma).findEvent('e1'),
      ).resolves.toEqual({
        id: 'e1',
        title: 'Deskovky ve středu',
        startsAt: new Date('2026-11-11T17:00:00.000Z'),
        endsAt: null,
        address: 'Herna Karlín',
        cancelReason: null,
        maxParticipants: 6,
        approvedCount: 3,
        organizerId: 'u1',
      });
      expect(prisma.event.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'e1' },
          select: expect.objectContaining({
            _count: {
              select: { participations: { where: { status: 'approved' } } },
            },
          }),
        }),
      );
    });

    it('is null for an event that is gone', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        new NotificationRepository(prisma).findEvent('nope'),
      ).resolves.toBeNull();
    });
  });

  describe('findRecipients', () => {
    it('asks only for the given users, and never for a blocked or deleted one', async () => {
      const prisma = mockDeep<PrismaService>();
      const users = [{ id: 'u2', name: 'Jana', email: 'jana@example.com' }];
      prisma.user.findMany.mockResolvedValue(users as never);

      await expect(
        new NotificationRepository(prisma).findRecipients(['u2', 'u3']),
      ).resolves.toEqual(users);
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ['u2', 'u3'] }, ...deliverable },
        }),
      );
    });

    it('does not ask the database for nobody', async () => {
      const prisma = mockDeep<PrismaService>();

      await expect(
        new NotificationRepository(prisma).findRecipients([]),
      ).resolves.toEqual([]);
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });
  });

  describe('findSaverIds (#80)', () => {
    const repository = (
      event: Record<string, unknown> | null,
    ): {
      prisma: ReturnType<typeof mockDeep<PrismaService>>;
      repo: NotificationRepository;
    } => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findUnique.mockResolvedValue(event as never);
      prisma.savedEvent.findMany.mockResolvedValue([{ userId: 'u5' }] as never);
      return { prisma, repo: new NotificationRepository(prisma) };
    };

    it('a public event: everyone who saved it but the author, never a blocked or deleted one', async () => {
      const { prisma, repo } = repository({
        visibility: 'public',
        organizerUserId: 'u1',
        groupId: null,
      });

      await expect(repo.findSaverIds('e1', 'u1')).resolves.toEqual(['u5']);

      expect(prisma.savedEvent.findMany).toHaveBeenCalledWith({
        where: {
          eventId: 'e1',
          userId: { not: 'u1' },
          user: { blockedAt: null, deletedAt: null },
        },
        select: { userId: true },
        orderBy: { createdAt: 'asc' },
      });
    });

    it('a members-only group event: only the organizer and active members, nobody the group blocked', async () => {
      const { prisma, repo } = repository({
        visibility: 'members',
        organizerUserId: 'u1',
        groupId: 'g1',
      });

      await repo.findSaverIds('e1', 'u3');

      expect(prisma.savedEvent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            eventId: 'e1',
            userId: { not: 'u3' },
            user: {
              blockedAt: null,
              deletedAt: null,
              groupMemberships: {
                none: { groupId: 'g1', status: 'blocked' },
              },
            },
            OR: [
              { userId: 'u1' },
              {
                user: {
                  groupMemberships: {
                    some: { groupId: 'g1', status: 'active' },
                  },
                },
              },
            ],
          },
        }),
      );
    });

    it('an event that is gone: nobody, nothing asked', async () => {
      const { prisma, repo } = repository(null);

      await expect(repo.findSaverIds('e1', 'u1')).resolves.toEqual([]);
      expect(prisma.savedEvent.findMany).not.toHaveBeenCalled();
    });
  });

  describe('hasUndecidedInAppSince (QA-A207)', () => {
    const key = {
      type: 'request_received' as const,
      targetId: 'e1',
      actorId: 'u2',
    };
    const since = new Date('2026-12-05T10:00:00Z');
    const decisions = ['request_approved', 'request_rejected'] as const;
    const asked = new Date('2026-12-06T10:00:00Z');

    it('an earlier request with no decision after it: a repeat', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.notification.findFirst
        .mockResolvedValueOnce({ createdAt: asked } as never)
        .mockResolvedValueOnce(null);

      await expect(
        new NotificationRepository(prisma).hasUndecidedInAppSince(key, since, [
          ...decisions,
        ]),
      ).resolves.toBe(true);
      expect(prisma.notification.findFirst).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            targetId: 'e1',
            createdAt: { gt: asked },
            OR: [
              { userId: 'u2', type: { in: [...decisions] } },
              { actorId: 'u2', type: { in: [] } },
            ],
          },
        }),
      );
    });

    it('joining after leaving is news: the opposite move answers the earlier one (review #694)', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.notification.findFirst
        .mockResolvedValueOnce({ createdAt: asked } as never)
        .mockResolvedValueOnce({ id: 'left' } as never);

      await expect(
        new NotificationRepository(prisma).hasUndecidedInAppSince(
          { type: 'participant_joined', targetId: 'e1', actorId: 'u2' },
          since,
          [],
          ['participant_left'],
        ),
      ).resolves.toBe(false);
    });

    it('a waiting request asked again lights the bell again (review #694)', async () => {
      const prisma = mockDeep<PrismaService>();

      await new NotificationRepository(prisma).reopenInApp(key, since);

      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { ...key, createdAt: { gte: since } },
        data: { readAt: null },
      });
    });

    it('decided since: a new request, not a repeat', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.notification.findFirst
        .mockResolvedValueOnce({ createdAt: asked } as never)
        .mockResolvedValueOnce({ id: 'n9' } as never);

      await expect(
        new NotificationRepository(prisma).hasUndecidedInAppSince(key, since, [
          ...decisions,
        ]),
      ).resolves.toBe(false);
    });

    it('no earlier request: not a repeat, and no second question', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.notification.findFirst.mockResolvedValueOnce(null);

      await expect(
        new NotificationRepository(prisma).hasUndecidedInAppSince(key, since, [
          ...decisions,
        ]),
      ).resolves.toBe(false);
      expect(prisma.notification.findFirst).toHaveBeenCalledTimes(1);
    });
  });

  describe('findEventManagers (QA-A330)', () => {
    it('is the organizer and, for a group’s event, its active admins, never a blocked or deleted one', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findUnique.mockResolvedValue({
        organizerUserId: 'u1',
        groupId: 'g1',
      } as never);
      prisma.user.findMany.mockResolvedValue([] as never);

      await new NotificationRepository(prisma).findEventManagers('e1');

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            ...deliverable,
            OR: [
              { id: 'u1' },
              {
                groupMemberships: {
                  some: { groupId: 'g1', role: 'admin', status: 'active' },
                },
              },
            ],
          },
        }),
      );
    });

    it('is the organizer alone for an event without a group, nobody for one that is gone', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findUnique.mockResolvedValueOnce({
        organizerUserId: 'u1',
        groupId: null,
      } as never);
      prisma.user.findMany.mockResolvedValue([] as never);
      const repository = new NotificationRepository(prisma);

      await repository.findEventManagers('e1');
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ...deliverable, OR: [{ id: 'u1' }] },
        }),
      );

      prisma.event.findUnique.mockResolvedValueOnce(null);
      await expect(repository.findEventManagers('nope')).resolves.toEqual([]);
    });
  });

  describe('findAudience (B-041)', () => {
    it('is those with a place or a waiting request, not the one excepted, not blocked or deleted', async () => {
      const prisma = mockDeep<PrismaService>();
      const jana = { id: 'u2', name: 'Jana', email: 'jana@example.com' };
      prisma.participation.findMany.mockResolvedValue([
        { user: jana },
      ] as never);

      await expect(
        new NotificationRepository(prisma).findAudience('e1', 'u1'),
      ).resolves.toEqual([jana]);
      expect(prisma.participation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            eventId: 'e1',
            status: { in: ['approved', 'pending'] },
            userId: { not: 'u1' },
            user: deliverable,
          },
        }),
      );
    });
  });

  describe('findPastParticipants (QA-A062)', () => {
    const jana = { id: 'u2', name: 'Jana', email: 'jana@example.com' };

    it('who went to the past event, not the new one’s organizer, nor who is already in or waiting', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findUnique.mockResolvedValue({
        organizerUserId: 'u1',
        groupId: null,
        visibility: 'public',
      } as never);
      prisma.participation.findMany.mockResolvedValue([
        { user: jana },
      ] as never);

      await expect(
        new NotificationRepository(prisma).findPastParticipants('e0', 'e1'),
      ).resolves.toEqual([jana]);
      expect(prisma.participation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            eventId: 'e0',
            status: 'approved',
            userId: { not: 'u1' },
            user: {
              ...deliverable,
              participations: { none: { eventId: 'e1' } },
              waitlists: { none: { eventId: 'e1' } },
            },
          },
        }),
      );
    });

    it.each([
      ['members', { some: { groupId: 'g1', status: 'active' } }],
      ['public', { none: { groupId: 'g1', status: 'blocked' } }],
    ])(
      'a group’s %s event: only who may see it',
      async (visibility, groupMemberships) => {
        const prisma = mockDeep<PrismaService>();
        prisma.event.findUnique.mockResolvedValue({
          organizerUserId: 'u1',
          groupId: 'g1',
          visibility,
        } as never);
        prisma.participation.findMany.mockResolvedValue([]);

        await new NotificationRepository(prisma).findPastParticipants(
          'e0',
          'e1',
        );
        expect(prisma.participation.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              user: expect.objectContaining({ groupMemberships }),
            }),
          }),
        );
      },
    );

    it('nobody for a new event that is gone', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        new NotificationRepository(prisma).findPastParticipants('e0', 'e1'),
      ).resolves.toEqual([]);
      expect(prisma.participation.findMany).not.toHaveBeenCalled();
    });
  });

  describe('claimWaitlist (PO-08, #547, review #550)', () => {
    const now = new Date('2026-11-29T10:00:00.000Z');

    /** A transaction that runs on the same mock, the event row as `FOR SHARE` reads it. */
    const setup = (
      event: {
        startsAt: Date;
        maxParticipants: number | null;
        offAppCount: number;
      } | null,
      approvedCount: number,
    ): DeepMockProxy<PrismaService> => {
      const prisma = mockDeep<PrismaService>();
      prisma.$transaction.mockImplementation(((
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      prisma.$queryRaw.mockResolvedValue((event ? [event] : []) as never);
      prisma.participation.count.mockResolvedValue(approvedCount);
      return prisma;
    };
    const ahead = {
      startsAt: new Date('2026-12-05T17:00:00.000Z'),
      maxParticipants: 6,
      offAppCount: 0,
    };

    it('a place really free: marks who waits and was not told of it yet, then gives them, the earliest first – all under the event’s lock', async () => {
      const prisma = setup(ahead, 5);
      const jana = { id: 'u2', name: 'Jana', email: 'jana@example.com' };
      prisma.eventWaitlist.findMany.mockResolvedValue([
        { user: jana },
      ] as never);

      await expect(
        new NotificationRepository(prisma).claimWaitlist('e1', now),
      ).resolves.toEqual([jana]);
      // the event row is locked FOR SHARE (published only) and the places recounted first
      const [sql] = prisma.$queryRaw.mock.calls[0]!;
      const text = (sql as unknown as string[]).join('?');
      expect(text).toContain('"status" = \'published\'');
      expect(text).toContain('FOR SHARE');
      // the people off the app take places too (#556)
      expect(text).toContain('"offAppCount"');
      expect(prisma.participation.count).toHaveBeenCalledWith({
        where: { eventId: 'e1', status: 'approved' },
      });
      // not told yet, or told over 12 hours ago (QA-A023); a mark of the last 12 hours stays
      expect(prisma.eventWaitlist.updateMany).toHaveBeenCalledWith({
        where: {
          eventId: 'e1',
          user: deliverable,
          OR: [
            { notifiedAt: null },
            { notifiedAt: { lt: new Date('2026-11-28T22:00:00.000Z') } },
          ],
        },
        data: { notifiedAt: now },
      });
      // only who this very delivery marked
      expect(prisma.eventWaitlist.findMany).toHaveBeenCalledWith({
        where: { eventId: 'e1', notifiedAt: now, user: deliverable },
        // the e-mail settings (PO-13) come with every recipient
        select: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              emailReminders: true,
              emailEventUpdates: true,
              emailRequests: true,
              emailMessages: true,
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
      });
      const lockAt = prisma.$queryRaw.mock.invocationCallOrder[0]!;
      const countAt = prisma.participation.count.mock.invocationCallOrder[0]!;
      const markAt =
        prisma.eventWaitlist.updateMany.mock.invocationCallOrder[0]!;
      expect(lockAt).toBeLessThan(countAt);
      expect(countAt).toBeLessThan(markAt);
      expect(markAt).toBeLessThan(
        prisma.eventWaitlist.findMany.mock.invocationCallOrder[0]!,
      );
      // waiting is not a participation: the participants are never read
      expect(prisma.participation.findMany).not.toHaveBeenCalled();
    });

    it('the recount says full (the place was taken meanwhile): nobody is marked or told', async () => {
      const prisma = setup(ahead, 6);

      await expect(
        new NotificationRepository(prisma).claimWaitlist('e1', now),
      ).resolves.toEqual([]);
      expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();
      expect(prisma.eventWaitlist.findMany).not.toHaveBeenCalled();
    });

    it('full only because of the people off the app (#556): nobody is marked or told', async () => {
      const prisma = setup({ ...ahead, offAppCount: 2 }, 4);

      await expect(
        new NotificationRepository(prisma).claimWaitlist('e1', now),
      ).resolves.toEqual([]);
      expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();
      expect(prisma.eventWaitlist.findMany).not.toHaveBeenCalled();
    });

    it('fewer people off the app leave a place: the waitlist is told (#556)', async () => {
      const prisma = setup({ ...ahead, offAppCount: 1 }, 4);
      const jana = { id: 'u2', name: 'Jana', email: 'jana@example.com' };
      prisma.eventWaitlist.findMany.mockResolvedValue([
        { user: jana },
      ] as never);

      await expect(
        new NotificationRepository(prisma).claimWaitlist('e1', now),
      ).resolves.toEqual([jana]);
    });

    it('full at one claim, a place free at a later one: the later one tells them', async () => {
      const prisma = setup(ahead, 6);
      const jana = { id: 'u2', name: 'Jana', email: 'jana@example.com' };
      prisma.eventWaitlist.findMany.mockResolvedValue([
        { user: jana },
      ] as never);
      const repository = new NotificationRepository(prisma);

      await expect(repository.claimWaitlist('e1', now)).resolves.toEqual([]);
      // nobody was marked by the full one, so the next real place is news to all
      expect(prisma.eventWaitlist.updateMany).not.toHaveBeenCalled();

      prisma.participation.count.mockResolvedValue(5);
      const later = new Date('2026-11-29T11:00:00.000Z');
      await expect(repository.claimWaitlist('e1', later)).resolves.toEqual([
        jana,
      ]);
      expect(prisma.eventWaitlist.updateMany).toHaveBeenCalledWith({
        where: {
          eventId: 'e1',
          user: deliverable,
          OR: [
            { notifiedAt: null },
            { notifiedAt: { lt: new Date('2026-11-28T23:00:00.000Z') } },
          ],
        },
        data: { notifiedAt: later },
      });
    });

    it('not published (cancelled, deactivated) or already started: nothing to take', async () => {
      const notPublished = setup(null, 0);
      await expect(
        new NotificationRepository(notPublished).claimWaitlist('e1', now),
      ).resolves.toEqual([]);
      expect(notPublished.eventWaitlist.updateMany).not.toHaveBeenCalled();

      const started = setup(
        {
          startsAt: new Date('2026-11-29T09:00:00.000Z'),
          maxParticipants: 6,
          offAppCount: 0,
        },
        1,
      );
      await expect(
        new NotificationRepository(started).claimWaitlist('e1', now),
      ).resolves.toEqual([]);
      expect(started.eventWaitlist.updateMany).not.toHaveBeenCalled();
    });

    it('releaseWaitlistClaim gives back only the mark of that claim, for these users', async () => {
      const prisma = mockDeep<PrismaService>();

      await new NotificationRepository(prisma).releaseWaitlistClaim('e1', now, [
        'u2',
      ]);

      expect(prisma.eventWaitlist.updateMany).toHaveBeenCalledWith({
        where: { eventId: 'e1', notifiedAt: now, userId: { in: ['u2'] } },
        data: { notifiedAt: null },
      });
    });
  });

  it('findWaitlist: who waits, the earliest first, without who made the change', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.eventWaitlist.findMany.mockResolvedValue([
      { user: { id: 'u7' } },
    ] as never);

    await expect(
      new NotificationRepository(prisma).findWaitlist('e1', 'u1'),
    ).resolves.toEqual([{ id: 'u7' }]);
    expect(prisma.eventWaitlist.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          eventId: 'e1',
          userId: { not: 'u1' },
        }),
        orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
      }),
    );
  });

  describe('takeCancelledWaitlist (PO-08, review #550)', () => {
    it('reads who waited on the cancelled event and clears the waitlist, in one transaction', async () => {
      const prisma = mockDeep<PrismaService>();
      prisma.$transaction.mockImplementation(((
        run: (tx: PrismaService) => Promise<unknown>,
      ) => run(prisma)) as never);
      const tomas = { id: 'u3', name: 'Tomáš', email: 'tomas@example.com' };
      prisma.eventWaitlist.findMany.mockResolvedValue([
        { user: tomas },
      ] as never);

      await expect(
        new NotificationRepository(prisma).takeCancelledWaitlist('e1'),
      ).resolves.toEqual([tomas]);
      const cancelled = { eventId: 'e1', event: { status: 'cancelled' } };
      expect(prisma.eventWaitlist.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ...cancelled, user: deliverable },
        }),
      );
      expect(prisma.eventWaitlist.deleteMany).toHaveBeenCalledWith({
        where: cancelled,
      });
      expect(
        prisma.eventWaitlist.findMany.mock.invocationCallOrder[0],
      ).toBeLessThan(
        prisma.eventWaitlist.deleteMany.mock.invocationCallOrder[0],
      );
    });
  });

  describe('findPersonNames (#346)', () => {
    it('gives the full name and the nickname, or null for nobody', async () => {
      const prisma = mockDeep<PrismaService>();
      const repository = new NotificationRepository(prisma);
      const names = { name: 'Jana Malá', nickname: 'Jana' };
      prisma.user.findUnique.mockResolvedValueOnce(names as never);
      prisma.user.findUnique.mockResolvedValueOnce(null);

      await expect(repository.findPersonNames('u2')).resolves.toEqual(names);
      await expect(repository.findPersonNames('u9')).resolves.toBeNull();
    });
  });

  describe('group announcements (#194)', () => {
    it('findAnnouncement gives what the e-mail says, with the group', async () => {
      const prisma = mockDeep<PrismaService>();
      const row = {
        id: 'an1',
        subject: 'Pauza',
        body: 'Přes svátky se nehraje.',
        senderId: 'u1',
        group: { id: 'g1', name: 'Florbal Podvinný mlýn' },
      };
      prisma.groupAnnouncement.findUnique.mockResolvedValue(row as never);

      await expect(
        new NotificationRepository(prisma).findAnnouncement('an1'),
      ).resolves.toEqual(row);
    });

    it('findActiveMembers is the active members, admins too, not blocked or deleted', async () => {
      const prisma = mockDeep<PrismaService>();
      const jana = { id: 'u2', name: 'Jana', email: 'jana@example.com' };
      prisma.groupMember.findMany.mockResolvedValue([{ user: jana }] as never);

      await expect(
        new NotificationRepository(prisma).findActiveMembers('g1'),
      ).resolves.toEqual([jana]);
      expect(prisma.groupMember.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            groupId: 'g1',
            status: 'active',
            user: deliverable,
          },
        }),
      );
    });
  });

  describe("the organizer's message (#176)", () => {
    it('findEventMessage gives what the e-mail says, with the event', async () => {
      const prisma = mockDeep<PrismaService>();
      const row = {
        id: 'm1',
        subject: 'Sraz u vchodu',
        body: 'Vezmi si sálovky.',
        senderId: 'u1',
        event: { id: 'e1', title: 'Deskovky ve středu' },
      };
      prisma.eventMessage.findUnique.mockResolvedValue(row as never);

      await expect(
        new NotificationRepository(prisma).findEventMessage('m1'),
      ).resolves.toEqual(row);
    });

    it('findApprovedParticipants is only the approved, without the organizer, not blocked or deleted', async () => {
      const prisma = mockDeep<PrismaService>();
      const jana = { id: 'u2', name: 'Jana', email: 'jana@example.com' };
      prisma.participation.findMany.mockResolvedValue([
        { user: jana },
      ] as never);

      await expect(
        new NotificationRepository(prisma).findApprovedParticipants('e1', 'u1'),
      ).resolves.toEqual([jana]);
      expect(prisma.participation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            eventId: 'e1',
            status: 'approved',
            userId: { not: 'u1' },
            user: deliverable,
          },
        }),
      );
    });
  });
});
