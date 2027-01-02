import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { mockDeep } from 'jest-mock-extended';
import { AccountRepository, GroupsRunAloneError } from './account.repository';

const now = new Date('2026-11-23T12:00:00Z');

describe('AccountRepository.deleteAccount (B-080, #64)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new AccountRepository(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((async (
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      photoImageKey: null,
      deletedAt: null,
    } as never);
    prisma.participation.findMany.mockResolvedValue([
      { eventId: 'e1' },
    ] as never);
    prisma.rating.findMany.mockResolvedValue([]);
    prisma.participantRating.findMany.mockResolvedValue([]);
    prisma.event.findMany.mockResolvedValue([{ id: 'e1' }] as never);
    // an admin of no group: nothing to lock (#594)
    prisma.groupMember.findMany.mockResolvedValue([]);
  });

  describe('two admins deleting at once (#594, BE-1)', () => {
    const adminOf = (...groupIds: string[]): void => {
      prisma.groupMember.findMany.mockResolvedValue(
        groupIds.map((groupId) => ({ groupId })) as never,
      );
    };
    const adminsLeft = (...counts: [string, number][]): void => {
      // groupBy's generic overloads are too deep for jest-mock-extended's types
      (prisma.groupMember.groupBy as unknown as jest.Mock).mockResolvedValue(
        counts.map(([groupId, all]) => ({
          groupId,
          _count: { _all: all },
        })) as never,
      );
    };

    it('locks the groups it is an active admin of, in id order, and counts their admins again', async () => {
      adminOf('g1', 'g2');
      adminsLeft(['g1', 2], ['g2', 3]);

      await repository.deleteAccount('u1', now);

      expect(prisma.groupMember.findMany).toHaveBeenCalledWith({
        where: {
          userId: 'u1',
          role: 'admin',
          status: 'active',
          group: { status: 'active' },
        },
        select: { groupId: true },
        orderBy: { groupId: 'asc' },
      });
      // the user's lock, one per group, then the event's
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(4);
      expect(prisma.groupMember.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          by: ['groupId'],
          where: {
            groupId: { in: ['g1', 'g2'] },
            role: 'admin',
            status: 'active',
          },
        }),
      );
      expect(prisma.groupMember.deleteMany).toHaveBeenCalled();
    });

    it('the other admin got out first: the group is theirs alone, and nothing is written', async () => {
      adminOf('g1', 'g2');
      adminsLeft(['g1', 2], ['g2', 1]);

      const deletion = repository.deleteAccount('u1', now);

      await expect(deletion).rejects.toBeInstanceOf(GroupsRunAloneError);
      await expect(deletion).rejects.toMatchObject({ groupIds: ['g2'] });
      expect(prisma.groupMember.deleteMany).not.toHaveBeenCalled();
      expect(prisma.participation.updateMany).not.toHaveBeenCalled();
    });

    it('no group, no extra locks or counts', async () => {
      await repository.deleteAccount('u1', now);

      // the user's lock and the event's
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(2);
      expect(prisma.groupMember.groupBy).not.toHaveBeenCalled();
    });
  });

  // review of #638: a FOR UPDATE here would block the foreign-key check of a row inserted under
  // a group's lock (an event, an announcement) while this waits for that lock: a deadlock
  it('locks the user row without blocking foreign-key checks, before the groups', async () => {
    await repository.deleteAccount('u1', now);
    const locks = prisma.$executeRaw.mock.calls.map(([strings]) =>
      (strings as unknown as readonly string[]).join('?'),
    );
    expect(locks[0]).toContain('FROM "user"');
    expect(locks[0]).toContain('FOR NO KEY UPDATE');
  });

  it('anonymizes the row once, only while it is not deleted yet', async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1', deletedAt: null },
      data: expect.objectContaining({
        name: 'Smazaný uživatel',
        email: 'deleted-u1@deleted.invalid',
        bio: null,
        image: null,
        username: null,
        homeLocalityId: null,
        deletedAt: now,
      }),
    });
  });

  // the unique e-mail changes, which locks the row as FOR UPDATE: whoever gives this account a
  // place holds the event and waits for the row, so the event comes first
  it('anonymizes the row only with the events locked', async () => {
    await repository.deleteAccount('u1', now);

    expect(prisma.user.updateMany.mock.invocationCallOrder[0]!).toBeGreaterThan(
      prisma.$executeRaw.mock.invocationCallOrder[1]!,
    );
  });

  it('gives up places and requests on events not started yet, past ones stay', async () => {
    await expect(repository.deleteAccount('u1', now)).resolves.toEqual([
      { eventId: 'e1', assigned: [] },
    ]);
    expect(prisma.participation.updateMany).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        status: { in: ['approved', 'pending'] },
        event: { startsAt: { gt: now } },
      },
      data: { status: 'withdrawn', updatedAt: now },
    });
    // ratings and past participations are not touched: they show the new name
    expect(prisma.rating.deleteMany).not.toHaveBeenCalled();
    expect(prisma.rating.updateMany).not.toHaveBeenCalled();
    expect(prisma.participation.deleteMany).not.toHaveBeenCalled();
  });

  it('locks the events before the places are read, and after the memberships are gone (#79)', async () => {
    await repository.deleteAccount('u1', now);

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: {
        startsAt: { gt: now },
        OR: [
          {
            participations: {
              some: {
                userId: 'u1',
                status: { in: ['approved', 'pending'] },
                event: { startsAt: { gt: now } },
              },
            },
          },
          { waitlist: { some: { userId: 'u1' } } },
        ],
      },
      select: { id: true },
    });
    // the first lock is the user's
    const eventLock = prisma.$executeRaw.mock.invocationCallOrder[1]!;
    expect(
      prisma.groupMember.deleteMany.mock.invocationCallOrder[0]!,
    ).toBeLessThan(eventLock);
    expect(eventLock).toBeLessThan(
      prisma.participation.findMany.mock.invocationCallOrder[0]!,
    );
  });

  // the user row is only anonymized, so event_waitlist's onDelete: Cascade never fires (#547)
  it('removes the waitlist places (#550)', async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.eventWaitlist.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  it('makes signing in impossible and removes friendships, memberships and personal lists', async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.account.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.friendship.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ requesterId: 'u1' }, { addresseeId: 'u1' }] },
    });
    expect(prisma.groupMember.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.userInterest.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.verification.deleteMany).toHaveBeenCalled();
  });

  it("removes the Najdi parťáka traces, the others' upozornění about the person and the e-mail log", async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.friendRequestLog.deleteMany).toHaveBeenCalledWith({
      where: { requesterId: 'u1' },
    });
    expect(prisma.partnerSkip.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ skipperId: 'u1' }, { skippedId: 'u1' }] },
    });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [{ targetType: 'user', targetId: 'u1' }, { actorId: 'u1' }],
      },
    });
    expect(prisma.notificationLog.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  it('removes the promotions of the person’s events (#104)', async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.eventPromotion.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  it('removes the toppings of the person’s events (#69)', async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.topping.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  it('ends the paid plan, the payments stay (#594)', async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.subscription.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  // the user row is only anonymized, so saved_event's onDelete: Cascade never fires (review #549)
  it('removes the saved events (#546)', async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.savedEvent.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  // review #574 BE-2: the words the person wrote, kept in others' reports, go with the account
  it('clears the snapshots of their ratings in reports, the reports stay (#67)', async () => {
    prisma.rating.findMany.mockResolvedValue([{ id: 'ra1' }] as never);
    prisma.participantRating.findMany.mockResolvedValue([
      { id: 'pr1' },
      { id: 'pr2' },
    ] as never);

    await repository.deleteAccount('u1', now);

    expect(prisma.rating.findMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      select: { id: true },
    });
    // as an organizer, the author of their events' participant ratings
    expect(prisma.participantRating.findMany).toHaveBeenCalledWith({
      where: { event: { organizerUserId: 'u1' } },
      select: { id: true },
    });
    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: {
        targetSnapshot: { not: Prisma.DbNull },
        OR: [
          { targetType: 'rating', targetId: { in: ['ra1'] } },
          {
            targetType: 'participant_rating',
            targetId: { in: ['pr1', 'pr2'] },
          },
        ],
      },
      data: { targetSnapshot: Prisma.DbNull },
    });
    expect(prisma.report.deleteMany).not.toHaveBeenCalled();
  });

  it('touches no report when the person wrote no rating (#67)', async () => {
    prisma.rating.findMany.mockResolvedValue([]);
    prisma.participantRating.findMany.mockResolvedValue([]);

    await repository.deleteAccount('u1', now);

    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  // a.b@x.cz must not take xa.b@x.cz's links with it: only the user's own id, exactly
  it("removes only the person's own BetterAuth links, by the exact user id", async () => {
    await repository.deleteAccount('u1', now);
    expect(prisma.verification.deleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.verification.deleteMany).toHaveBeenCalledWith({
      where: { value: 'u1' },
    });
    expect(
      JSON.stringify(prisma.verification.deleteMany.mock.calls),
    ).not.toContain('contains');
  });

  it('clears the profile photo and deletes its image (#64)', async () => {
    prisma.user.findUnique.mockResolvedValue({
      photoImageKey: 'img-1',
    } as never);
    await repository.deleteAccount('u1', now);
    expect(prisma.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ photoImageKey: null }),
      }),
    );
    expect(prisma.uploadedImage.delete).toHaveBeenCalledWith({
      where: { key: 'img-1' },
    });
  });

  it('deletes no image without a photo, nor when the account was deleted meanwhile', async () => {
    prisma.user.findUnique.mockResolvedValue({ photoImageKey: null } as never);
    await repository.deleteAccount('u1', now);
    expect(prisma.uploadedImage.delete).not.toHaveBeenCalled();

    prisma.user.findUnique.mockResolvedValue({
      photoImageKey: 'img-1',
      deletedAt: now,
    } as never);
    await repository.deleteAccount('u1', now);
    expect(prisma.uploadedImage.delete).not.toHaveBeenCalled();
  });

  it('writes nothing when the account was deleted meanwhile', async () => {
    prisma.user.findUnique.mockResolvedValue({ deletedAt: now } as never);
    await expect(repository.deleteAccount('u1', now)).resolves.toBeNull();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
    expect(prisma.participation.updateMany).not.toHaveBeenCalled();
  });
});

describe('AccountRepository.exportRows (#64)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new AccountRepository(prisma);

  it('reads nothing for a deleted account', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(repository.exportRows('u1')).resolves.toBeNull();
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u1', deletedAt: null } }),
    );
    expect(prisma.participation.findMany).not.toHaveBeenCalled();
  });

  it("scopes every list to the person's own id", async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'u1' } as never);
    await repository.exportRows('u1');
    const whereOf = (fn: { mock: { calls: unknown[][] } }) =>
      (fn.mock.calls[0][0] as { where: unknown }).where;
    expect(whereOf(prisma.participation.findMany)).toEqual({ userId: 'u1' });
    expect(whereOf(prisma.eventWaitlist.findMany)).toEqual({ userId: 'u1' });
    expect(whereOf(prisma.event.findMany)).toEqual({ organizerUserId: 'u1' });
    expect(whereOf(prisma.groupMember.findMany)).toEqual({ userId: 'u1' });
    expect(whereOf(prisma.notification.findMany)).toEqual({ userId: 'u1' });
    expect(whereOf(prisma.payment.findMany)).toEqual({ userId: 'u1' });
    expect(whereOf(prisma.report.findMany)).toEqual({ reporterId: 'u1' });
    expect(whereOf(prisma.friendship.findMany)).toEqual({
      OR: [{ requesterId: 'u1' }, { addresseeId: 'u1' }],
    });
    // whom I skipped, never who skipped me (#84)
    expect(whereOf(prisma.partnerSkip.findMany)).toEqual({ skipperId: 'u1' });
    expect(whereOf(prisma.friendRequestLog.findMany)).toEqual({
      requesterId: 'u1',
    });
    // the author of a participant's rating is the event's organizer (review #514)
    expect(whereOf(prisma.participantRating.findMany)).toEqual({
      event: { organizerUserId: 'u1' },
    });
    expect(whereOf(prisma.notificationLog.findMany)).toEqual({
      userId: 'u1',
      sentAt: { not: null },
    });
    expect(whereOf(prisma.savedEvent.findMany)).toEqual({ userId: 'u1' });
    expect(whereOf(prisma.eventPromotion.findMany)).toEqual({ userId: 'u1' });
  });
});

describe('AccountRepository.confirmAge (#594)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new AccountRepository(prisma);

  it('sets the time only where there is none, so a repeat keeps the first one', async () => {
    prisma.user.updateMany.mockResolvedValue({ count: 0 });
    await repository.confirmAge('u1', now);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1', ageConfirmedAt: null },
      data: { ageConfirmedAt: now },
    });
  });
});
