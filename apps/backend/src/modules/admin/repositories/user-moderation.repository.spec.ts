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
  return { prisma, repository: new UserModerationRepository(prisma) };
};

const spam = {
  reason: 'Spam',
  reasonKind: 'spam' as const,
  upcoming: 'cancel' as const,
};

const active: Row = { role: 'user', blockedAt: null, deletedAt: null };
const blocked: Row = { role: 'user', blockedAt: now, deletedAt: null };

describe('UserModerationRepository.blockUser (PO 26. 11., B-063)', () => {
  it('resolves the open reports of the profile and of everything they answer for (#71)', async () => {
    const { prisma, repository } = setup(active);
    prisma.report.findMany.mockResolvedValue([
      { targetType: 'event', targetId: 'e1' },
      { targetType: 'event', targetId: 'someone-elses' },
      { targetType: 'group', targetId: 'g1' },
      { targetType: 'participant_rating', targetId: 'pr1' },
    ] as never);
    prisma.event.findMany.mockResolvedValue([{ id: 'e1' }] as never);
    prisma.groupMember.findMany.mockResolvedValue([{ groupId: 'g1' }] as never);
    prisma.rating.findMany.mockResolvedValue([]);
    prisma.participantRating.findMany.mockResolvedValue([
      { id: 'pr1' },
    ] as never);

    await repository.blockUser('u1', 'admin1', spam, now, decideBlock);

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['e1', 'someone-elses'] }, organizerUserId: 'u1' },
      select: { id: true },
    });
    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: {
        status: 'open',
        OR: [
          { targetType: 'user', targetId: 'u1' },
          { targetType: 'event', targetId: 'e1' },
          { targetType: 'group', targetId: 'g1' },
          { targetType: 'participant_rating', targetId: 'pr1' },
        ],
      },
      data: { status: 'resolved', resolvedAt: now, resolvedById: 'admin1' },
    });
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
    ).resolves.toEqual({ ok: true });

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
    // „Zrušit“ is the service's, after the commit
    expect(prisma.event.updateMany).not.toHaveBeenCalled();
  });

  it('„Jen deaktivovat“ hides the upcoming published events, each under the block (#71)', async () => {
    const { prisma, repository } = setup(active);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1' },
      { id: 'e2' },
    ] as never);

    await repository.blockUser(
      'u1',
      'admin1',
      { ...spam, upcoming: 'deactivate' },
      now,
      decideBlock,
    );

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: {
        organizerUserId: 'u1',
        status: 'published',
        startsAt: { gt: now },
      },
      select: { id: true },
    });
    expect(prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['e1', 'e2'] }, status: 'published' },
      data: { status: 'hidden' },
    });
    expect(prisma.moderationAction.createMany).toHaveBeenCalledWith({
      data: ['e1', 'e2'].map((id) => ({
        type: 'hide_event',
        targetType: 'event',
        targetId: id,
        reason: 'Spam',
        adminId: 'admin1',
        parentId: 'block1',
      })),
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
      .mockResolvedValueOnce([{ id: 'block1' }] as never)
      .mockResolvedValueOnce([{ id: 'h1', targetId: 'e1' }] as never);

    await repository.unblockUser('u1', 'admin1', now, decideUnblock);

    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['block1'] } },
      data: { revertedAt: now, revertedById: 'admin1' },
    });
    expect(prisma.moderationAction.findMany).toHaveBeenLastCalledWith({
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

  it('a user who isn’t blocked: refused, nothing written', async () => {
    const { prisma, repository } = setup(active);

    await expect(
      repository.unblockUser('u1', 'admin1', now, decideUnblock),
    ).resolves.toEqual({ ok: false, refusal: 'USER_NOT_BLOCKED' });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.moderationAction.updateMany).not.toHaveBeenCalled();
  });
});
