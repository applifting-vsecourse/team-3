import { PrismaService } from '@/core/prisma/prisma.service';
import { PublicEvent } from '@/modules/event/domain/event';
import { eventOverWhere } from '@/modules/event/domain/event-over';
import { NO_NEW_REQUEST_STATUSES } from '@/modules/event/domain/participation';
import {
  publicEventInclude,
  toPublicEvent,
} from '@/modules/event/repositories/event.repository';
import {
  isWithinPromotionRadius,
  recommendedEventsWhere,
} from '@/modules/premium/domain/promotion';
import {
  groupRatingSummary,
  organizerRatingSummary,
  RatingSummary,
} from '@/modules/rating/domain/rating-summary';
import { buildOrganizerRatingsWhere } from '@/modules/rating/repositories/organizer-ratings-where';
import { LatLng } from '@/shared/geo/distance';
import { Injectable } from '@nestjs/common';

export type HomeLocality = {
  id: string;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  /** The city of a district; null for a city. */
  parentId: string | null;
};

/** What the landing page knows about the signed-in user; only their own data. */
export type HomeViewerData = {
  homeLocalityId: string | null;
  /** The profile's interests alone: who a promotion is for (#104), past events don't count. */
  profileInterestActivityIds: string[];
  /** Interests in the profile and activities of events the user took part in. */
  interestActivityIds: string[];
  /**
   * Upcoming events the user can't ask to join any more: with their place or
   * waiting request, or where the organizer rejected or removed them.
   */
  joinedEventIds: string[];
};

@Injectable()
export class HomeRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findLocality(id: string): Promise<HomeLocality | null> {
    return this.prisma.locality.findUnique({
      where: { id },
      select: {
        id: true,
        slug: true,
        name: true,
        lat: true,
        lng: true,
        parentId: true,
      },
    });
  }

  /** Null when the user doesn't exist (any more). */
  async findViewer(userId: string, now: Date): Promise<HomeViewerData | null> {
    const [user, attended, joined] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          homeLocalityId: true,
          interests: { select: { activityId: true } },
        },
      }),
      // B-027: „podle akcí, na kterých byl“ = an approved place at a past event (#272)
      this.prisma.participation.findMany({
        where: {
          userId,
          status: 'approved',
          event: { status: 'published', ...eventOverWhere(now) },
        },
        select: { event: { select: { activityId: true } } },
        distinct: ['eventId'],
      }),
      // not offered again: the backend wouldn't take a new request (decideJoin)
      this.prisma.participation.findMany({
        where: {
          userId,
          status: { in: NO_NEW_REQUEST_STATUSES },
          event: { startsAt: { gt: now } },
        },
        select: { eventId: true },
      }),
    ]);
    if (!user) return null;
    return {
      homeLocalityId: user.homeLocalityId,
      profileInterestActivityIds: user.interests.map(
        (interest) => interest.activityId,
      ),
      interestActivityIds: [
        ...new Set([
          ...user.interests.map((interest) => interest.activityId),
          ...attended.map((participation) => participation.event.activityId),
        ]),
      ],
      joinedEventIds: joined.map((participation) => participation.eventId),
    };
  }

  /**
   * Events promoted right now to this viewer (#104, `recommendedEventsWhere`): their interests,
   * within the okolí of their home, not theirs, not joined. Marked `isRecommended`.
   */
  async findRecommendedEvents(
    viewer: { id: string; interestActivityIds: string[]; home: LatLng },
    now: Date,
  ): Promise<PublicEvent[]> {
    if (viewer.interestActivityIds.length === 0) return [];
    const rows = await this.prisma.event.findMany({
      where: recommendedEventsWhere(viewer, now),
      include: publicEventInclude,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: 20,
    });
    return rows
      .filter((row) => isWithinPromotionRadius(viewer.home, row))
      .map((row) => ({
        // promoting is behind the paid plan, which is on when this runs (`HomeService`)
        ...toPublicEvent(row, now, true),
        isRecommended: true,
      }));
  }

  /**
   * Rating summaries of the given organizers and groups (B-060), keyed like
   * `ratingKeyOf`: `user:<id>` and `group:<id>`. Only the stars, never who
   * gave them.
   */
  async findRatingSummaries(owners: {
    userIds: string[];
    groupIds: string[];
  }): Promise<Map<string, RatingSummary>> {
    if (owners.userIds.length === 0 && owners.groupIds.length === 0) {
      return new Map();
    }
    const rows = await this.prisma.rating.findMany({
      where: buildOrganizerRatingsWhere(owners),
      select: {
        organizerStars: true,
        deletedAt: true,
        event: { select: { groupId: true, organizerUserId: true } },
      },
    });
    // one pass into buckets, not a filter of all rows per owner (QA-A451)
    const byUser = new Map<string, typeof rows>();
    const byGroup = new Map<string, typeof rows>();
    for (const row of rows) {
      const { groupId, organizerUserId } = row.event;
      const [buckets, key] =
        groupId === null ? [byUser, organizerUserId] : [byGroup, groupId];
      const bucket = buckets.get(key);
      if (bucket) bucket.push(row);
      else buckets.set(key, [row]);
    }
    const summaries = new Map<string, RatingSummary>();
    for (const userId of owners.userIds) {
      const own = byUser.get(userId) ?? [];
      summaries.set(`user:${userId}`, organizerRatingSummary(own));
    }
    for (const groupId of owners.groupIds) {
      const own = byGroup.get(groupId) ?? [];
      summaries.set(`group:${groupId}`, groupRatingSummary(own, groupId));
    }
    return summaries;
  }
}
