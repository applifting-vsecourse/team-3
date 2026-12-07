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
  prisma.event.findMany.mockResolvedValue([] as never);
  return { prisma, repository: new UserModerationRepository(prisma) };
};

const active: Row = { role: 'user', blockedAt: null, deletedAt: null };
const blocked: Row = { role: 'user', blockedAt: now, deletedAt: null };

describe('UserModerationRepository.blockUser (PO 26. 11., B-063)', () => {
  it('resolves the open reports of the profile, with the block’s reason (#71)', async () => {
    const { prisma, repository } = setup(active);

    await repository.blockUser('u1', 'admin1', 'Spam', now, decideBlock);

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

    await repository.blockUser('u1', 'admin1', 'Spam', now, decideBlock);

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

    await repository.blockUser('u1', 'admin1', 'Spam', now, decideBlock);

    // only the profile: no upcoming event was deactivated
    expect(prisma.report.updateMany).toHaveBeenCalledTimes(1);
    const [{ where }] = prisma.report.updateMany.mock.calls[0]! as [
      { where: { OR: unknown[] } },
    ];
    expect(where.OR).toEqual([{ targetType: 'user', targetId: 'u1' }]);
  });

  it('a refused block resolves nothing', async () => {
    const { prisma, repository } = setup(blocked);

    await repository.blockUser('u1', 'admin1', 'Spam', now, decideBlock);

    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it('locks the user, blocks them, ends their sessions and writes block_user with who and why', async () => {
    const { prisma, repository } = setup(active);

    await expect(
      repository.blockUser('u1', 'admin1', 'Spam', now, decideBlock),
    ).resolves.toEqual({ ok: true, hiddenEventIds: [] });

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
        adminId: 'admin1',
      },
    });
  });

  it('deactivates their upcoming published events, each under its lock with its own hide_event (QA-A025)', async () => {
    const { prisma, repository } = setup(active);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1' },
      { id: 'e2' },
    ] as never);
    // e2 changed under its lock (already hidden by someone else): skipped
    prisma.event.updateMany
      .mockResolvedValueOnce({ count: 1 } as never)
      .mockResolvedValueOnce({ count: 0 } as never);

    await expect(
      repository.blockUser('u1', 'admin1', 'Spam', now, decideBlock),
    ).resolves.toEqual({ ok: true, hiddenEventIds: ['e1'] });

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: {
        organizerUserId: 'u1',
        status: 'published',
        startsAt: { gt: now },
      },
      select: { id: true },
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
      },
    });
    expect(
      prisma.moderationAction.create.mock.calls.filter(
        ([args]) =>
          (args as { data: { type: string } }).data.type === 'hide_event',
      ),
    ).toHaveLength(1);
  });

  it('a refused block changes and writes nothing', async () => {
    const { prisma, repository } = setup(blocked);

    await expect(
      repository.blockUser('u1', 'admin1', 'Spam', now, decideBlock),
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
        repository.blockUser('u1', 'admin1', 'Spam', now, decideBlock),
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
    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: {
        type: 'block_user',
        targetType: 'user',
        targetId: 'u1',
        revertedAt: null,
      },
      data: { revertedAt: now, revertedById: 'admin1' },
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
