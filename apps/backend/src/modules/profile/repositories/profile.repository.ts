import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import type { PersonNameRow } from '@/modules/person/domain/person-name';
import {
  PROFILE_OVERVIEW_TAKE,
  profileSelect,
  type ProfileChanges,
  type ProfileOverviewRecord,
  type ProfileRow,
} from '@/modules/profile/domain/profile';
import { summarizeTotals } from '@/modules/rating/domain/rating-summary';
import {
  copyImage,
  createImage,
  deleteImage,
} from '@/shared/image/image-records';
import type { NewImage } from '@/shared/image/uploaded-image';
import { Injectable } from '@nestjs/common';

/** The checked changes as Prisma's update of the user. */
export const toUserUpdate = ({
  homeLocalityId,
  interestIds,
  ...fields
}: ProfileChanges): Prisma.UserUpdateInput => ({
  ...fields,
  ...(homeLocalityId === undefined
    ? {}
    : {
        homeLocality:
          homeLocalityId === null
            ? { disconnect: true }
            : { connect: { id: homeLocalityId } },
      }),
  // one nested update replaces the owner's interests atomically
  ...(interestIds === undefined
    ? {}
    : {
        interests: {
          deleteMany: {},
          create: interestIds.map((id) => ({ activity: { connect: { id } } })),
        },
      }),
});

const onboardingSelect = {
  onboardingCompletedAt: true,
  nickname: true,
  homeLocality: { select: { slug: true } },
  _count: { select: { interests: true } },
} satisfies Prisma.UserSelect;
type OnboardingRow = Prisma.UserGetPayload<{ select: typeof onboardingSelect }>;

/** Locks the user's row (a concurrent upload waits) and returns the photo it has now. */
async function lockPhoto(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<string | null> {
  await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { photoImageKey: true },
  });
  return user?.photoImageKey ?? null;
}

@Injectable()
export class ProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  get(userId: string): Promise<ProfileRow | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: profileSelect,
    });
  }

  /**
   * Saves the profile; with `photo` also sets (a new image) or removes (null)
   * the uploaded photo (#64). The photo is an `UploadedImage` as an event's or
   * a group's (#77): the new one is created and the previous one deleted in
   * the same transaction, so a replaced photo leaves nothing behind.
   *
   * `rekeyPhoto`: without a new photo, the kept one moves to a new key in the
   * same transaction and the old key is deleted, so the URL the people who
   * may no longer see it had stops working (#64, a narrower `photoVisibility`).
   *
   * `expected`: the home-change counter as read before (#84). The write happens only while it
   * still holds (compare-and-set), so two requests at once can't both pass the daily limit;
   * null when another one got there first (a new photo then rolls back with the rest).
   */
  async save(
    userId: string,
    changes: ProfileChanges,
    options: {
      photo?: NewImage | null;
      rekeyPhoto?: boolean;
      expected?: Pick<
        Prisma.UserWhereInput,
        'homeLocalityChangeDay' | 'homeLocalityChangeCount'
      >;
    } = {},
  ): Promise<ProfileRow | null> {
    const { photo, rekeyPhoto, expected } = options;
    const data = toUserUpdate(changes);
    const where = { id: userId, deletedAt: null, blockedAt: null, ...expected };
    try {
      if (photo === undefined && rekeyPhoto) {
        return await this.prisma.$transaction(async (tx) => {
          const previous = await lockPhoto(tx, userId);
          const key = previous ? await copyImage(tx, previous) : null;
          const profile = await tx.user.update({
            where,
            data: { ...data, ...(key ? { photo: { connect: { key } } } : {}) },
            select: profileSelect,
          });
          if (previous && key) await deleteImage(tx, previous);
          return profile;
        });
      }
      if (photo === undefined) {
        return await this.prisma.user.update({
          where,
          data,
          select: profileSelect,
        });
      }
      return await this.prisma.$transaction(async (tx) => {
        const previous = await lockPhoto(tx, userId);
        const key = photo ? await createImage(tx, photo) : null;
        const profile = await tx.user.update({
          where,
          data: {
            ...data,
            photo: key ? { connect: { key } } : { disconnect: true },
          },
          select: profileSelect,
        });
        if (previous) await deleteImage(tx, previous);
        return profile;
      });
    } catch (error) {
      if (
        expected &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        return null;
      }
      throw error;
    }
  }

  async finishOnboarding(
    userId: string,
    changes: ProfileChanges,
    photo?: NewImage,
  ): Promise<OnboardingRow | null> {
    const owner = { id: userId, deletedAt: null, blockedAt: null };
    const completedAt = new Date();
    try {
      // The profile and completion marker are written together. A retry or
      // another tab cannot replace the preferences after the first success;
      // its photo then rolls back with the rest (#64).
      return await this.prisma.$transaction(async (tx) => {
        const previous = photo ? await lockPhoto(tx, userId) : null;
        const key = photo ? await createImage(tx, photo) : null;
        const saved = await tx.user.update({
          where: { ...owner, onboardingCompletedAt: null },
          data: {
            ...toUserUpdate(changes),
            ...(key ? { photo: { connect: { key } } } : {}),
            onboardingCompletedAt: completedAt,
            updatedAt: completedAt,
          },
          select: onboardingSelect,
        });
        if (previous) await deleteImage(tx, previous);
        return saved;
      });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2025'
      ) {
        throw error;
      }
      return this.prisma.user.findUnique({
        where: { ...owner, onboardingCompletedAt: { not: null } },
        select: onboardingSelect,
      });
    }
  }

  async localityExists(id: string): Promise<boolean> {
    return (
      (await this.prisma.locality.findUnique({
        where: { id },
        select: { id: true },
      })) !== null
    );
  }

  async interestsExist(ids: string[]): Promise<boolean> {
    const rows = await this.prisma.activity.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    return rows.length === ids.length;
  }

  async overview(userId: string): Promise<ProfileOverviewRecord> {
    const take = PROFILE_OVERVIEW_TAKE;
    const participantWhere: Prisma.ParticipantRatingWhereInput = {
      participantId: userId,
      deletedAt: null,
      event: { status: 'published' },
    };
    // The same rows organizerRatingSummary counts: no deleted ratings, no group events.
    const organizerWhere: Prisma.RatingWhereInput = {
      deletedAt: null,
      event: { organizerUserId: userId, groupId: null, status: 'published' },
    };
    const [participant, participantTotals, organizer, organizerTotals] =
      await Promise.all([
        this.prisma.participantRating.findMany({
          where: participantWhere,
          select: {
            id: true,
            stars: true,
            comment: true,
            createdAt: true,
            event: {
              select: {
                id: true,
                title: true,
                organizer: {
                  select: {
                    id: true,
                    name: true,
                    nickname: true,
                    deletedAt: true,
                    blockedAt: true,
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take,
        }),
        this.prisma.participantRating.aggregate({
          where: participantWhere,
          _sum: { stars: true },
          _count: { _all: true },
        }),
        this.prisma.rating.findMany({
          where: organizerWhere,
          select: {
            id: true,
            organizerStars: true,
            comment: true,
            createdAt: true,
            user: {
              select: {
                id: true,
                name: true,
                nickname: true,
                deletedAt: true,
                blockedAt: true,
              },
            },
            event: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take,
        }),
        this.prisma.rating.aggregate({
          where: organizerWhere,
          _sum: { organizerStars: true },
          _count: { _all: true },
        }),
      ]);
    return {
      // The whole history, not just the loaded slice: count = all ratings.
      participantSummary: summarizeTotals(
        participantTotals._sum.stars ?? 0,
        participantTotals._count._all,
      ),
      organizerSummary: summarizeTotals(
        organizerTotals._sum.organizerStars ?? 0,
        organizerTotals._count._all,
      ),
      participantRatings: participant.map((row) => ({
        id: row.id,
        stars: row.stars,
        comment: row.comment,
        createdAt: row.createdAt,
        event: { id: row.event.id, title: row.event.title },
        // a projection: nothing else the adapter hands over gets through
        author: shownAuthor(row.event.organizer),
        isAuthorDeleted: row.event.organizer.deletedAt !== null,
      })),
      organizerRatings: organizer.map((row) => ({
        id: row.id,
        stars: row.organizerStars,
        comment: row.comment,
        createdAt: row.createdAt,
        event: { id: row.event.id, title: row.event.title },
        author: shownAuthor(row.user),
        isAuthorDeleted: row.user.deletedAt !== null,
      })),
    };
  }
}

/**
 * Who wrote a rating, or null for a deleted or blocked account (QA-A135): its profile is 404,
 * so it is no link, as on someone else's profile (`public-profile.ts`).
 */
function shownAuthor(person: {
  id: string;
  name: string;
  nickname: string;
  deletedAt: Date | null;
  blockedAt: Date | null;
}): PersonNameRow | null {
  if (person.deletedAt || person.blockedAt) return null;
  return { id: person.id, name: person.name, nickname: person.nickname };
}
