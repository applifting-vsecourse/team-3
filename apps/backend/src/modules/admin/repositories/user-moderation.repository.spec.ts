import { PrismaService } from '@/core/prisma/prisma.service';
import {
  decideBlock,
  decideUnblock,
} from '@/modules/admin/domain/user-moderation';
import { mockDeep } from 'jest-mock-extended';
import { UserModerationRepository } from './user-moderation.repository';

const now = new Date('2026-11-27T10:00:00.000Z');

type Row = {
  role: string;
  blockedAt: Date | null;
  deletedAt: Date | null;
} | null;

const setup = (
  user: Row,
): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: UserModerationRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // the transaction client is the same mock
  prisma.$transaction.mockImplementation(((
    run: (tx: PrismaService) => Promise<unknown>,
  ) => run(prisma)) as never);
  prisma.user.findUnique.mockResolvedValue(user as never);
  prisma.report.updateMany.mockResolvedValue({ count: 0 });
  prisma.report.findMany.mockResolvedValue([]);
  prisma.moderationAction.create.mockResolvedValue({ id: 'block1' } as never);
  prisma.moderationAction.findMany.mockResolvedValue([]);
  prisma.event.findMany.mockResolvedValue([] as never);
  return { prisma, repository: new UserModerationRepository(prisma) };
};

const spam = {
  reason: 'Spam',
  reasonKind: 'spam' as const,
  upcoming: 'cancel' as const,
};

const deactivate = { ...spam, upcoming: 'deactivate' as const };

const active: Row = { role: 'user', blockedAt: null, deletedAt: null };
const blocked: Row = { role: 'user', blockedAt: now, deletedAt: null };

describe('UserModerationRepository.blockUser (PO 26. 11., B-063)', () => {
  it('resolves the open reports of the profile, with the block’s reason (#71)', async () => {
    const { prisma, repository } = setup(active);

    await repository.blockUser('u1', 'admin1', spam, now, decideBlock);

    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: { status: 'open', OR: [{ targetType: 'user', targetId: 'u1' }] },
      data: {
        status: 'resolved',
        resolvedAt: now,
        resolvedById: 'admin1',
        resolutionNote: 'Spam',
      },
    });
  });

  it('resolves the reports of the events it deactivated, with their reason (review #698)', async () => {
    const { prisma, repository } = setup(active);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1' },
      { id: 'e2' },
    ] as never);
    // e2 was hidden meanwhile by someone else: not this block's, its reports aren't touched here
    prisma.event.updateMany
      .mockResolvedValueOnce({ count: 1 } as never)
      .mockResolvedValueOnce({ count: 0 } as never);

    await repository.blockUser('u1', 'admin1', deactivate, now, decideBlock);

    expect(prisma.report.updateMany).toHaveBeenLastCalledWith({
      where: { status: 'open', OR: [{ targetType: 'event', targetId: 'e1' }] },
      data: {
        status: 'resolved',
        resolvedAt: now,
        resolvedById: 'admin1',
        resolutionNote: 'Organizátor je zablokovaný: Spam',
      },
    });
  });

  it('leaves open what stays public: a group they run with another admin, past events, their ratings (review #698)', async () => {
    const { prisma, repository } = setup(active);
    prisma.report.findMany.mockResolvedValue([
      { targetType: 'group', targetId: 'g1' },
      { targetType: 'event', targetId: 'past-event' },
      { targetType: 'rating', targetId: 'r1' },
    ] as never);

    await repository.blockUser('u1', 'admin1', spam, now, decideBlock);

    // only the profile: no upcoming event was deactivated
    expect(prisma.report.updateMany).toHaveBeenCalledTimes(1);
    const [{ where }] = prisma.report.updateMany.mock.calls[0]! as [
      { where: { OR: unknown[] } },
    ];
    expect(where.OR).toEqual([{ targetType: 'user', targetId: 'u1' }]);
  });

  it('a refused block resolves nothing', async () => {
    const { prisma, repository } = setup(blocked);

    await repository.blockUser('u1', 'admin1', spam, now, decideBlock);

    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it('locks the user, blocks them, ends their sessions and writes block_user with who and why', async () => {
    const { prisma, repository } = setup(active);

    await expect(
      repository.blockUser('u1', 'admin1', spam, now, decideBlock),
    ).resolves.toEqual({
      ok: true,
      cancelledEventIds: [],
      announcedEventIds: [],
      hiddenEventIds: [],
    });

    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { blockedAt: now },
    });
    // signed out everywhere at once
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.moderationAction.create).toHaveBeenCalledWith({
      data: {
        type: 'block_user',
        targetType: 'user',
        targetId: 'u1',
        reason: 'Spam',
        reasonKind: 'spam',
        adminId: 'admin1',
        reportCount: 0,
      },
      select: { id: true },
    });
  });

  it('„Jen deaktivovat“ hides their upcoming published events, each under its lock with its own hide_event under the block (QA-A025, #71)', async () => {
    const { prisma, repository } = setup(active);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', status: 'published' },
      { id: 'e2', status: 'published' },
    ] as never);
    // e2 changed under its lock (already hidden by someone else): skipped
    prisma.event.updateMany
      .mockResolvedValueOnce({ count: 1 } as never)
      .mockResolvedValueOnce({ count: 0 } as never);

    await expect(
      repository.blockUser('u1', 'admin1', deactivate, now, decideBlock),
    ).resolves.toEqual({
      ok: true,
      cancelledEventIds: [],
      announcedEventIds: [],
      hiddenEventIds: ['e1'],
    });

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: {
        organizerUserId: 'u1',
        status: { in: ['published'] },
        startsAt: { gt: now },
      },
      select: { id: true, status: true },
      orderBy: { id: 'asc' },
    });
    expect(prisma.event.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 'e1', status: 'published' },
      data: { status: 'hidden' },
    });
    // the user's lock, then one lock per event
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(3);
    expect(prisma.moderationAction.create).toHaveBeenCalledWith({
      data: {
        type: 'hide_event',
        targetType: 'event',
        targetId: 'e1',
        reason: 'Organizátor je zablokovaný: Spam',
        adminId: 'admin1',
        parentId: 'block1',
      },
    });
    expect(
      prisma.moderationAction.create.mock.calls.filter(
        ([args]) =>
          (args as { data: { type: string } }).data.type === 'hide_event',
      ),
    ).toHaveLength(1);
  });

  it('„Zrušit“ cancels their upcoming events in the block’s transaction, each under its lock (review #701)', async () => {
    const { prisma, repository } = setup(active);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', status: 'published' },
      { id: 'e2', status: 'hidden' },
      { id: 'e3', status: 'published' },
    ] as never);
    // read again under the lock: e3 was cancelled by its organizer meanwhile
    prisma.event.findUnique
      .mockResolvedValueOnce({
        status: 'published',
        startsAt: new Date('2026-12-01T10:00:00Z'),
      } as never)
      .mockResolvedValueOnce({
        status: 'hidden',
        startsAt: new Date('2026-12-02T10:00:00Z'),
      } as never)
      .mockResolvedValueOnce({
        status: 'cancelled',
        startsAt: new Date('2026-12-03T10:00:00Z'),
      } as never);

    await expect(
      repository.blockUser('u1', 'admin1', spam, now, decideBlock),
    ).resolves.toEqual({
      ok: true,
      cancelledEventIds: ['e1', 'e2'],
      // only the published one had people to tell
      announcedEventIds: ['e1'],
      hiddenEventIds: [],
    });

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: {
        organizerUserId: 'u1',
        status: { in: ['published', 'hidden'] },
        startsAt: { gt: now },
      },
      select: { id: true, status: true },
      orderBy: { id: 'asc' },
    });
    // the user's lock, then one lock per event
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(4);
    expect(prisma.event.update).toHaveBeenCalledTimes(2);
    expect(prisma.event.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'e1' },
      data: {
        status: 'cancelled',
        cancelReason: 'Akci zrušil správce HobbyHubu.',
        cancelledAt: now,
        promotedUntil: null,
      },
    });
    expect(prisma.event.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'e2' },
      data: {
        status: 'cancelled',
        cancelReason: 'Akci zrušil správce HobbyHubu.',
        cancelledAt: now,
      },
    });
    // the published one gives its topping and promotion back, as a cancellation does (#69, #104)
    expect(prisma.topping.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.eventPromotion.updateMany).toHaveBeenCalledTimes(1);
    // nothing deactivated, so nothing comes back with unblocking
    expect(prisma.event.updateMany).not.toHaveBeenCalled();
    expect(prisma.report.updateMany).toHaveBeenLastCalledWith({
      where: {
        status: 'open',
        OR: [
          { targetType: 'event', targetId: 'e1' },
          { targetType: 'event', targetId: 'e2' },
        ],
      },
      data: {
        status: 'resolved',
        resolvedAt: now,
        resolvedById: 'admin1',
        resolutionNote: 'Organizátor je zablokovaný: Spam',
      },
    });
  });

  it('a refused block changes and writes nothing', async () => {
    const { prisma, repository } = setup(blocked);

    await expect(
      repository.blockUser('u1', 'admin1', spam, now, decideBlock),
    ).resolves.toEqual({ ok: false, refusal: 'USER_ALREADY_BLOCKED' });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
    expect(prisma.moderationAction.create).not.toHaveBeenCalled();
    expect(prisma.event.updateMany).not.toHaveBeenCalled();
  });

  it('no such user, or a deleted account: null', async () => {
    for (const user of [
      null,
      { role: 'user', blockedAt: null, deletedAt: now },
    ]) {
      const { prisma, repository } = setup(user);

      await expect(
        repository.blockUser('u1', 'admin1', spam, now, decideBlock),
      ).resolves.toBeNull();
      expect(prisma.user.update).not.toHaveBeenCalled();
    }
  });
});

describe('UserModerationRepository.unblockUser (PO 26. 11., B-063)', () => {
  it('unblocks and marks the block reverted, by whom and when: the state is back', async () => {
    const { prisma, repository } = setup(blocked);

    await expect(
      repository.unblockUser('u1', 'admin1', now, decideUnblock),
    ).resolves.toEqual({ ok: true });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { blockedAt: null },
    });
    expect(prisma.moderationAction.findMany).toHaveBeenCalledWith({
      where: {
        type: 'block_user',
        targetType: 'user',
        targetId: 'u1',
        revertedAt: null,
      },
      select: { id: true },
    });
  });

  it('publishes again the events the block only deactivated, and marks them reverted (#71)', async () => {
    const { prisma, repository } = setup(blocked);
    prisma.moderationAction.findMany
      // the groups to lock first: an event without a group
      .mockResolvedValueOnce([{ targetId: 'e1' }] as never)
      .mockResolvedValueOnce([{ id: 'block1' }] as never)
      .mockResolvedValueOnce([{ id: 'h1', targetId: 'e1' }] as never);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', groupId: null },
    ] as never);

    await repository.unblockUser('u1', 'admin1', now, decideUnblock);

    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['block1'] } },
      data: { revertedAt: now, revertedById: 'admin1' },
    });
    expect(prisma.moderationAction.findMany).toHaveBeenCalledWith({
      where: {
        parentId: { in: ['block1'] },
        type: 'hide_event',
        revertedAt: null,
      },
      select: { id: true, targetId: true },
    });
    // a cancelled one stays cancelled: only a still hidden event comes back
    expect(prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['e1'] }, status: 'hidden' },
      data: { status: 'published' },
    });
    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['h1'] } },
      data: { revertedAt: now, revertedById: 'admin1' },
    });
  });

  it('an event whose group was deactivated meanwhile stays hidden and moves under the group (review #706)', async () => {
    const { prisma, repository } = setup(blocked);
    prisma.moderationAction.findMany
      .mockResolvedValueOnce([{ targetId: 'e1' }, { targetId: 'e2' }] as never)
      .mockResolvedValueOnce([{ id: 'block1' }] as never)
      .mockResolvedValueOnce([
        { id: 'h1', targetId: 'e1' },
        { id: 'h2', targetId: 'e2' },
      ] as never)
      // g2 deactivated after the block: e2 was hidden already, so the group didn't take it
      .mockResolvedValueOnce([
        { id: 'hg1', targetId: 'g2', reason: 'Skupina prodává doplňky.' },
      ] as never);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', groupId: 'g1' },
      { id: 'e2', groupId: 'g2' },
    ] as never);

    await repository.unblockUser('u1', 'admin1', now, decideUnblock);

    // the groups locked before the user, as restoring a group takes them
    const locks = prisma.$executeRaw.mock.calls.map(([sql]) =>
      (sql as unknown as TemplateStringsArray).join('?'),
    );
    expect(locks.slice(0, 3)).toEqual([
      'SELECT 1 FROM "group" WHERE "id" = ? FOR SHARE',
      'SELECT 1 FROM "group" WHERE "id" = ? FOR SHARE',
      'SELECT 1 FROM "user" WHERE "id" = ? FOR UPDATE',
    ]);
    expect(prisma.moderationAction.findMany).toHaveBeenLastCalledWith({
      where: {
        type: 'hide_group',
        targetType: 'group',
        targetId: { in: ['g1', 'g2'] },
        revertedAt: null,
      },
      select: { id: true, targetId: true, reason: true },
    });
    // its group link would be 404 (EVENT_GROUP_HIDDEN)
    expect(prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['e1'] }, status: 'hidden' },
      data: { status: 'published' },
    });
    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['h1'] } },
      data: { revertedAt: now, revertedById: 'admin1' },
    });
    // comes back with the group, with the group's reason
    expect(prisma.moderationAction.update).toHaveBeenCalledWith({
      where: { id: 'h2' },
      data: { parentId: 'hg1', reason: 'Skupina prodává doplňky.' },
    });
  });

  it('a user who isn’t blocked: refused, nothing written', async () => {
    const { prisma, repository } = setup(active);

    await expect(
      repository.unblockUser('u1', 'admin1', now, decideUnblock),
    ).resolves.toEqual({ ok: false, refusal: 'USER_NOT_BLOCKED' });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.moderationAction.updateMany).not.toHaveBeenCalled();
  });
});
