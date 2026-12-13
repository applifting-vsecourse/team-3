import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import type { PublicEvent } from '@/modules/event/domain/event';
import { notBlockedInGroupWhere } from '@/modules/event/repositories/blocked-group-where';
import {
  publicEventInclude,
  toPublicEvent,
} from '@/modules/event/repositories/event.repository';
import { sharedEventsWhere } from '@/modules/partner/domain/partner-suggestions';
import {
  FRIEND_UPCOMING_TAKE,
  friendUpcomingEventsWhere,
  ORGANIZING_TAKE,
  organizingEventsWhere,
} from '@/modules/user/domain/friend-events';
import {
  finishedEventWhere,
  PAST_EVENTS_TAKE,
  type AttendedEventRecord,
  type PersonalRatingRecord,
  type PublicEventRecord,
  type PublicUserRecord,
  type ReceivedRatingRecord,
} from '@/modules/user/domain/public-profile';
import { Config } from '@/shared/config/config.service';
import { Injectable } from '@nestjs/common';

/** What a past event card needs (Figma Karta akce/Proběhlá řádek). */
const pastEventSelect = {
  id: true,
  title: true,
  startsAt: true,
  endsAt: true,
  status: true,
  visibility: true,
  groupId: true,
  organizerUserId: true,
  address: true,
  minParticipants: true,
  offAppCount: true,
  locality: { select: { id: true, slug: true, name: true } },
  activity: {
    select: {
      id: true,
      slug: true,
      name: true,
      category: {
        select: { id: true, slug: true, name: true, icon: true },
      },
    },
  },
  _count: {
    select: { participations: { where: { status: 'approved' } } },
  },
} satisfies Prisma.EventSelect;

export type PublicProfileDetails = {
  received: ReceivedRatingRecord[];
  personal: PersonalRatingRecord[];
  events: PublicEventRecord[];
};
@Injectable()
export class UserRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: Config,
  ) {}

  getPublicUser(id: string): Promise<PublicUserRecord | null> {
    return this.prisma.user.findFirst({
      where: { id, deletedAt: null, blockedAt: null },
      select: {
        id: true,
        name: true,
        nickname: true,
        bio: true,
        photoImageKey: true,
        photoVisibility: true,
        bioVisibility: true,
        pastEventsVisibility: true,
        interests: {
          select: { activity: { select: { id: true, name: true } } },
          orderBy: { activity: { name: 'asc' } },
        },
      },
    });
  }
  /** „Kam jde“ for a friend (#307): the nearest few, as the event cards show them. */
  async friendUpcomingEvents(
    personId: string,
    viewerId: string,
    now: Date,
  ): Promise<PublicEvent[]> {
    const events = await this.prisma.event.findMany({
      where: friendUpcomingEventsWhere(personId, viewerId, now),
      include: publicEventInclude,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: FRIEND_UPCOMING_TAKE,
    });
    return events.map((event) =>
      toPublicEvent(event, now, this.config.premiumEnabled),
    );
  }

  /** „Pořádá“ (QA-A013): the nearest upcoming public events the person organizes. */
  async organizingEvents(
    personId: string,
    viewerId: string | null,
    now: Date,
  ): Promise<PublicEvent[]> {
    const events = await this.prisma.event.findMany({
      where: organizingEventsWhere(personId, viewerId, now),
      include: publicEventInclude,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: ORGANIZING_TAKE,
    });
    return events.map((event) =>
      toPublicEvent(event, now, this.config.premiumEnabled),
    );
  }

  async details(userId: string, now: Date): Promise<PublicProfileDetails> {
    const finished = finishedEventWhere(now);
    const [received, personal, events] = await Promise.all([
      this.prisma.participantRating.findMany({
        where: {
          participantId: userId,
          deletedAt: null,
          event: { status: 'published', ...finished },
        },
        select: {
          id: true,
          stars: true,
          comment: true,
          createdAt: true,
          deletedAt: true,
          event: {
            select: {
              id: true,
              title: true,
              visibility: true,
              status: true,
              startsAt: true,
              endsAt: true,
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
      }),
      this.prisma.rating.findMany({
        where: {
          deletedAt: null,
          event: {
            organizerUserId: userId,
            groupId: null,
            status: 'published',
            ...finished,
          },
        },
        select: {
          organizerStars: true,
          eventStars: true,
          deletedAt: true,
          event: {
            select: {
              id: true,
              groupId: true,
              organizerUserId: true,
              status: true,
              startsAt: true,
              endsAt: true,
            },
          },
        },
      }),
      this.prisma.event.findMany({
        where: {
          organizerUserId: userId,
          groupId: null,
          visibility: 'public',
          status: 'published',
          ...finished,
        },
        select: pastEventSelect,
        orderBy: { startsAt: 'desc' },
      }),
    ]);
    return { received, personal, events };
  }

  /** Someone reported the person and the report is still open (QA-A252, review #702). */
  async hasOpenReport(personId: string): Promise<boolean> {
    const report = await this.prisma.report.findFirst({
      where: { targetType: 'user', targetId: personId, status: 'open' },
      select: { id: true },
    });
    return report !== null;
  }

  /**
   * „Společně na N akcích“ (#608, #555): past events where both had an approved place — the
   * same rule as a Najdi parťáka card (`sharedEventsWhere`). Only the count leaves here.
   */
  async sharedEventsCount(
    viewerId: string,
    personId: string,
    now: Date,
  ): Promise<number> {
    return this.prisma.participation.count({
      where: sharedEventsWhere(viewerId, [personId], now),
    });
  }

  /**
   * Whether the person has applied to an event the viewer organizes (B-014,
   * #64): a pending or an approved application, at any time.
   */
  async isOrganizerFor(viewerId: string, personId: string): Promise<boolean> {
    const application = await this.prisma.participation.findFirst({
      where: {
        userId: personId,
        status: { in: ['pending', 'approved'] },
        event: { organizerUserId: viewerId },
      },
      select: { id: true },
    });
    return application !== null;
  }

  /**
   * Visited events (#64): public, published and over, with an approved place,
   * organized by someone else (their own are `organizedEvents`); the latest
   * first, at most PAST_EVENTS_TAKE. None of a group that blocked the viewer
   * (#63, review #610): its events are 404 for them; in the query, so the
   * list still holds PAST_EVENTS_TAKE.
   */
  attendedEvents(
    personId: string,
    now: Date,
    viewerId: string | null = null,
  ): Promise<AttendedEventRecord[]> {
    return this.prisma.event.findMany({
      where: {
        participations: { some: { userId: personId, status: 'approved' } },
        organizerUserId: { not: personId },
        visibility: 'public',
        status: 'published',
        ...finishedEventWhere(now),
        ...(viewerId ? { AND: [notBlockedInGroupWhere(viewerId)] } : {}),
      },
      select: {
        ...pastEventSelect,
        ratings: { where: { deletedAt: null }, select: { eventStars: true } },
      },
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      take: PAST_EVENTS_TAKE,
    });
  }

  /**
   * Of these events, the ones of a group that blocked the viewer (#63, review #610), not
   * their own: the profile leaves them out of what it links to, as their detail is 404.
   */
  async eventsHiddenFrom(
    viewerId: string,
    eventIds: string[],
  ): Promise<Set<string>> {
    if (eventIds.length === 0) return new Set();
    const rows = await this.prisma.event.findMany({
      where: {
        id: { in: eventIds },
        organizerUserId: { not: viewerId },
        group: { members: { some: { userId: viewerId, status: 'blocked' } } },
      },
      select: { id: true },
    });
    return new Set(rows.map(({ id }) => id));
  }
}
