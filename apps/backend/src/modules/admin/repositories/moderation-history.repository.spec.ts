import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { ModerationHistoryRepository } from './moderation-history.repository';

const now = new Date('2026-12-06T10:00:00.000Z');
const admin = { id: 'admin1', name: 'Hana Kovářová' };

const action = (fields: Record<string, unknown>): Record<string, unknown> => ({
  id: 'a1',
  type: 'block_user',
  targetType: 'user',
  targetId: 'u1',
  reason: 'Výhrůžky.',
  reasonKind: 'dangerous',
  reportCount: 2,
  parentId: null,
  createdAt: now,
  revertedAt: null,
  admin,
  revertedBy: null,
  ...fields,
});

const setup = (): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: ModerationHistoryRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  prisma.$transaction.mockImplementation(((
    run: (tx: PrismaService) => Promise<unknown>,
  ) => run(prisma)) as never);
  for (const model of [
    prisma.event,
    prisma.user,
    prisma.group,
    prisma.rating,
    prisma.participantRating,
  ])
    (model.findMany as jest.Mock).mockResolvedValue([]);
  return { prisma, repository: new ModerationHistoryRepository(prisma) };
};

describe('ModerationHistoryRepository.list (#71, Figma S-01h)', () => {
  it('a page of rows with their targets’ names and whether they go back', async () => {
    const { prisma, repository } = setup();
    prisma.moderationAction.findMany.mockResolvedValue([
      action({}),
      action({
        id: 'a2',
        type: 'delete_rating',
        targetType: 'rating',
        targetId: 'r1',
        revertedAt: now,
        revertedBy: admin,
      }),
      action({
        id: 'a3',
        type: 'dismiss_reports',
        targetType: 'event',
        targetId: 'gone',
        reason: '',
      }),
    ] as never);
    prisma.moderationAction.count.mockResolvedValue(23);
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', name: 'Karel Svoboda', blockedAt: now },
    ] as never);
    prisma.rating.findMany.mockResolvedValue([
      {
        id: 'r1',
        eventId: 'e9',
        deletedAt: null,
        event: { title: 'Lezení' },
        user: { name: 'Anonym 42', deletedAt: null },
      },
    ] as never);

    const page = await repository.list(
      { filter: 'all', period: 'all', q: '', page: 2 },
      now,
    );

    expect(prisma.moderationAction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { parentId: null },
        skip: 20,
        take: 20,
      }),
    );
    expect(page.total).toBe(23);
    expect(page.items.map((item) => [item.target, item.canRevert])).toEqual([
      [{ label: 'Karel Svoboda', eventId: null }, true],
      [{ label: 'Anonym 42 · k akci Lezení', eventId: 'e9' }, false],
      [{ label: null, eventId: null }, false],
    ]);
  });

  it('a search looks for the targets by name first', async () => {
    const { prisma, repository } = setup();
    prisma.moderationAction.findMany.mockResolvedValue([]);
    prisma.moderationAction.count.mockResolvedValue(0);
    prisma.event.findMany.mockResolvedValueOnce([{ id: 'e1' }] as never);

    await repository.list(
      { filter: 'all', period: 'all', q: 'deskovky', page: 1 },
      now,
    );

    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { title: { contains: 'deskovky', mode: 'insensitive' } },
      }),
    );
    expect(prisma.moderationAction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ targetId: { in: ['e1'] } }]),
        }),
      }),
    );
  });
});

describe('ModerationHistoryRepository.list › „Vrátit“ (#71)', () => {
  it('only while the target is as the intervention left it', async () => {
    const { prisma, repository } = setup();
    prisma.moderationAction.findMany.mockResolvedValue([
      action({
        id: 'a1',
        type: 'hide_event',
        targetType: 'event',
        targetId: 'e1',
      }),
      action({
        id: 'a2',
        type: 'hide_event',
        targetType: 'event',
        targetId: 'e2',
      }),
      action({ id: 'a3', type: 'block_user', targetId: 'u1' }),
      action({ id: 'a4', type: 'block_user', targetId: 'gone' }),
    ] as never);
    prisma.moderationAction.count.mockResolvedValue(4);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', title: 'Deskovky', status: 'hidden' },
      // cancelled with a block since: nothing to publish again
      { id: 'e2', title: 'Volejbal', status: 'cancelled' },
    ] as never);
    // unblocked another way
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', name: 'Karel Svoboda', blockedAt: null },
    ] as never);

    const page = await repository.list(
      { filter: 'all', period: 'all', q: '', page: 1 },
      now,
    );

    expect(page.items.map((item) => item.canRevert)).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });
});

describe('ModerationHistoryRepository.restoreRating (B-063)', () => {
  it('puts the rating back and marks its deletion reverted', async () => {
    const { prisma, repository } = setup();
    prisma.rating.findUnique.mockResolvedValue({ deletedAt: now } as never);

    await expect(
      repository.restoreRating('rating', 'r1', 'admin1', now),
    ).resolves.toBe('restored');

    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.rating.update).toHaveBeenCalledWith({
      where: { id: 'r1' },
      data: { deletedAt: null },
    });
    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: {
        type: 'delete_rating',
        targetType: 'rating',
        targetId: 'r1',
        revertedAt: null,
      },
      data: { revertedAt: now, revertedById: 'admin1' },
    });
  });

  it('a rating that is there already changes nothing', async () => {
    const { prisma, repository } = setup();
    prisma.participantRating.findUnique.mockResolvedValue({
      deletedAt: null,
    } as never);

    await expect(
      repository.restoreRating('participant_rating', 'p1', 'admin1', now),
    ).resolves.toBe('not-deleted');
    expect(prisma.moderationAction.updateMany).not.toHaveBeenCalled();
  });

  it('no such rating', async () => {
    const { prisma, repository } = setup();
    prisma.rating.findUnique.mockResolvedValue(null);

    await expect(
      repository.restoreRating('rating', 'r1', 'admin1', now),
    ).resolves.toBeNull();
  });
});
