import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import { closeOpenReports } from '@/modules/admin/repositories/report-resolution';
import { Injectable } from '@nestjs/common';

/** A participant's rating of an event (`rating`) or an organizer's of a participant. */
export type RatingKind = 'rating' | 'participant_rating';

export type DeleteRatingOutcome = 'deleted' | 'already-deleted';

/** Locks the rating's row and reads whether it is deleted; null when there is no such rating. */
const lockedRating = async (
  tx: Prisma.TransactionClient,
  kind: RatingKind,
  ratingId: string,
): Promise<{ deletedAt: Date | null } | null> => {
  const select = { deletedAt: true } as const;
  if (kind === 'rating') {
    await tx.$executeRaw`SELECT 1 FROM "rating" WHERE "id" = ${ratingId} FOR UPDATE`;
    return tx.rating.findUnique({ where: { id: ratingId }, select });
  }
  await tx.$executeRaw`SELECT 1 FROM "participant_rating" WHERE "id" = ${ratingId} FOR UPDATE`;
  return tx.participantRating.findUnique({ where: { id: ratingId }, select });
};

/**
 * The superadmin deletes a reported rating (#71, B-063: „smazat hodnocení“). Not for good: the
 * row stays with `deletedAt`, every list and average leaves it out, and the history can put it
 * back (PR 3). Under a row lock, like the other interventions.
 */
@Injectable()
export class RatingModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Deletes the rating, writes `delete_rating` with the reason and resolves the rating's open
   * reports. Null when there is no such rating.
   */
  async deleteRating(
    kind: RatingKind,
    ratingId: string,
    adminId: string,
    reason: string,
    now: Date,
  ): Promise<DeleteRatingOutcome | null> {
    return this.prisma.$transaction(async (tx) => {
      const row = await lockedRating(tx, kind, ratingId);
      if (!row) return null;
      if (row.deletedAt) return 'already-deleted';
      if (kind === 'rating') {
        await tx.rating.update({
          where: { id: ratingId },
          data: { deletedAt: now },
        });
      } else {
        await tx.participantRating.update({
          where: { id: ratingId },
          data: { deletedAt: now },
        });
      }
      const reportCount = await closeOpenReports(
        tx,
        [{ targetType: kind, targetId: ratingId }],
        'resolved',
        adminId,
        now,
        reason,
      );
      await tx.moderationAction.create({
        data: {
          type: 'delete_rating',
          targetType: kind,
          targetId: ratingId,
          reason,
          adminId,
          reportCount,
        },
      });
      return 'deleted';
    });
  }
}
