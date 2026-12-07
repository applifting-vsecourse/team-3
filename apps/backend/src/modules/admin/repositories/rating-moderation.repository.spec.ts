import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { RatingModerationRepository } from './rating-moderation.repository';

const now = new Date('2026-12-06T10:00:00.000Z');

const setup = (
  row: { deletedAt: Date | null } | null,
): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: RatingModerationRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // the transaction client is the same mock
  prisma.$transaction.mockImplementation(((
    run: (tx: PrismaService) => Promise<unknown>,
  ) => run(prisma)) as never);
  prisma.rating.findUnique.mockResolvedValue(row as never);
  prisma.participantRating.findUnique.mockResolvedValue(row as never);
  prisma.report.updateMany.mockResolvedValue({ count: 2 });
  return { prisma, repository: new RatingModerationRepository(prisma) };
};

describe('RatingModerationRepository.deleteRating (#71)', () => {
  it('locks the rating, deletes it, writes delete_rating and resolves its reports', async () => {
    const { prisma, repository } = setup({ deletedAt: null });

    await expect(
      repository.deleteRating('rating', 'r1', 'admin1', 'Urážky', now),
    ).resolves.toBe('deleted');

    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.rating.update).toHaveBeenCalledWith({
      where: { id: 'r1' },
      data: { deletedAt: now },
    });
    expect(prisma.moderationAction.create).toHaveBeenCalledWith({
      data: {
        type: 'delete_rating',
        targetType: 'rating',
        targetId: 'r1',
        reason: 'Urážky',
        adminId: 'admin1',
        reportCount: 2,
      },
    });
    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: {
        status: 'open',
        OR: [{ targetType: 'rating', targetId: 'r1' }],
      },
      data: {
        status: 'resolved',
        resolvedAt: now,
        resolvedById: 'admin1',
        resolutionNote: 'Urážky',
      },
    });
  });

  it('an organizer’s rating of a participant is its own table', async () => {
    const { prisma, repository } = setup({ deletedAt: null });

    await repository.deleteRating(
      'participant_rating',
      'p1',
      'admin1',
      'Urážky',
      now,
    );

    expect(prisma.participantRating.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { deletedAt: now },
    });
    expect(prisma.rating.update).not.toHaveBeenCalled();
  });

  it('a deleted one is refused and a missing one is null, both writing nothing', async () => {
    const deleted = setup({ deletedAt: now });
    await expect(
      deleted.repository.deleteRating('rating', 'r1', 'admin1', 'x', now),
    ).resolves.toBe('already-deleted');
    expect(deleted.prisma.moderationAction.create).not.toHaveBeenCalled();

    const missing = setup(null);
    await expect(
      missing.repository.deleteRating('rating', 'r1', 'admin1', 'x', now),
    ).resolves.toBeNull();
    expect(missing.prisma.report.updateMany).not.toHaveBeenCalled();
  });
});
