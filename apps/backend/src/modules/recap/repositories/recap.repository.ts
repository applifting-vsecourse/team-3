import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import type { ParticipationStatus } from '@/modules/event/domain/participation';
import { sharedEventsWhere } from '@/modules/partner/domain/partner-suggestions';
import { friendsAmongWhere } from '@/modules/person/domain/close-people-where';
import {
  personNameSelect,
  type PersonNameRow,
} from '@/modules/person/domain/person-name';
import { wasHeld, type RecapEventRecord } from '@/modules/recap/domain/recap';
import type { LatLng } from '@/shared/geo/distance';
import { Injectable } from '@nestjs/common';

export type RecapUser = {
  registeredAt: Date;
  home: LatLng | null;
  interestIds: string[];
};

const recapEventSelect = {
  id: true,
  title: true,
  startsAt: true,
  endsAt: true,
  minParticipants: true,
  offAppCount: true,
  lat: true,
  lng: true,
  visibility: true,
  locality: { select: { id: true, slug: true, name: true } },
  activity: {
    select: {
      id: true,
      slug: true,
      name: true,
      category: { select: { slug: true, icon: true } },
    },
  },
  participations: {
    where: { status: 'approved' },
    select: {
      user: {
        select: {
          id: true,
          ...personNameSelect,
          deletedAt: true,
          blockedAt: true,
        },
      },
    },
  },
} satisfies Prisma.EventSelect;

/** Whether an event took place, without loading who came. */
const heldSelect = {
  minParticipants: true,
  offAppCount: true,
  _count: { select: { participations: { where: { status: 'approved' } } } },
} satisfies Prisma.EventSelect;

const wasCountedHeld = ({
  _count,
  ...event
}: Prisma.EventGetPayload<{ select: typeof heldSelect }>): boolean =>
  wasHeld({ ...event, approvedCount: _count.participations });

const toRecord = (
  {
    participations,
    ...event
  }: Prisma.EventGetPayload<{ select: typeof recapEventSelect }>,
  viewerId: string,
): RecapEventRecord => ({
  ...event,
  // a deleted account still took its place, so the event took place all the same
  approvedCount: participations.length,
  people: participations
    .map(({ user }) => user)
    .filter(
      (user) => user.id !== viewerId && !user.deletedAt && !user.blockedAt,
    )
    .map(({ id, nickname, name }) => ({ id, nickname, name })),
});

@Injectable()
export class RecapRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Null for an account that is gone (deleted or blocked). */
  async findUser(userId: string): Promise<RecapUser | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null, blockedAt: null },
      select: {
        createdAt: true,
        homeLocality: { select: { lat: true, lng: true } },
        interests: { select: { activityId: true } },
      },
    });
    return (
      user && {
        registeredAt: user.createdAt,
        home: user.homeLocality,
        interestIds: user.interests.map(({ activityId }) => activityId),
      }
    );
  }

  async findEvents(
    viewerId: string,
    where: Prisma.EventWhereInput,
  ): Promise<RecapEventRecord[]> {
    const events = await this.prisma.event.findMany({
      where,
      select: recapEventSelect,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    return events.map((event) => toRecord(event, viewerId));
  }

  /** The last `take` of them, the newest first. */
  async findLatestEvents(
    viewerId: string,
    where: Prisma.EventWhereInput,
    take: number,
  ): Promise<RecapEventRecord[]> {
    const events = await this.prisma.event.findMany({
      where,
      select: recapEventSelect,
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      take,
    });
    return events.map((event) => toRecord(event, viewerId));
  }

  /** The activities of those of the events that took place. */
  async findActivityIds(where: Prisma.EventWhereInput): Promise<Set<string>> {
    const events = await this.prisma.event.findMany({
      where,
      select: { activityId: true, ...heldSelect },
    });
    return new Set(
      events.filter(wasCountedHeld).map(({ activityId }) => activityId),
    );
  }

  /** Which of `otherIds` I had already been with at an event that took place before `before`. */
  async findAlreadyMet(
    viewerId: string,
    otherIds: string[],
    before: Date,
  ): Promise<Set<string>> {
    if (otherIds.length === 0) return new Set();
    const rows = await this.prisma.participation.findMany({
      where: sharedEventsWhere(viewerId, otherIds, before),
      select: { userId: true, event: { select: heldSelect } },
    });
    return new Set(
      rows
        .filter(({ event }) => wasCountedHeld(event))
        .map(({ userId }) => userId),
    );
  }

  async findFriendIds(
    viewerId: string,
    otherIds: string[],
  ): Promise<Set<string>> {
    if (otherIds.length === 0) return new Set();
    const rows = await this.prisma.friendship.findMany({
      where: friendsAmongWhere(viewerId, otherIds),
      select: { requesterId: true, addresseeId: true },
    });
    return new Set(
      rows.map(({ requesterId, addresseeId }) =>
        requesterId === viewerId ? addresseeId : requesterId,
      ),
    );
  }

  /** A card's viewer role hides refusals, but those rule out another sign-up too. */
  async findParticipationStatuses(
    userId: string,
    eventIds: string[],
  ): Promise<Map<string, ParticipationStatus>> {
    if (eventIds.length === 0) return new Map();
    const rows = await this.prisma.participation.findMany({
      where: { userId, eventId: { in: eventIds } },
      select: { eventId: true, status: true },
    });
    return new Map(rows.map(({ eventId, status }) => [eventId, status]));
  }

  /**
   * „Petr jde“: my friends with an approved place at these events. A friend sees it on the
   * profile's „Kam jde“ too, so it tells nothing new.
   */
  async findFriendsGoing(
    viewerId: string,
    eventIds: string[],
  ): Promise<Map<string, PersonNameRow[]>> {
    const going = new Map<string, PersonNameRow[]>();
    if (eventIds.length === 0) return going;
    const rows = await this.prisma.participation.findMany({
      where: {
        eventId: { in: eventIds },
        status: 'approved',
        user: {
          deletedAt: null,
          blockedAt: null,
          OR: [
            {
              sentFriendRequests: {
                some: { addresseeId: viewerId, status: 'accepted' },
              },
            },
            {
              receivedFriendRequests: {
                some: { requesterId: viewerId, status: 'accepted' },
              },
            },
          ],
        },
      },
      select: {
        eventId: true,
        user: { select: { id: true, ...personNameSelect } },
      },
      orderBy: { createdAt: 'asc' },
    });
    for (const { eventId, user } of rows) {
      going.set(eventId, [...(going.get(eventId) ?? []), user]);
    }
    return going;
  }
}
