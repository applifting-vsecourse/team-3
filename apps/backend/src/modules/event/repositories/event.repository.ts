import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { computeCapacity } from '@/modules/event/domain/capacity';
import {
  EventDetail,
  EventParticipant,
  EventRequest,
  GroupEvent,
  GroupEventsWhen,
  MyEvent,
  MyEventsTab,
  NewEvent,
  PublicEvent,
  PublicEventFilters,
} from '@/modules/event/domain/event';
import type { EventCursor } from '@/modules/event/domain/event-cursor';
import {
  EventMessage,
  MessageInput,
  MessageRefusal,
} from '@/modules/event/domain/event-message';
import {
  eventNotOverWhere,
  eventOverWhere,
} from '@/modules/event/domain/event-over';
import {
  UpdateDecision,
  UpdateRefusal,
  UpdateState,
} from '@/modules/event/domain/event-update';
import { INTEREST_STATUSES } from '@/modules/event/domain/interest';
import {
  NextEventCandidate,
  NextEventSource,
} from '@/modules/event/domain/next-event';
import {
  JoinDecision,
  JoinState,
  ParticipationRefusal,
  ParticipationStatus,
  RemovalDecision,
  RequestsState,
} from '@/modules/event/domain/participation';
import {
  isPromotedAt,
  isPromotingList,
  placementOf,
  withPromoted,
  type EventPlacement,
} from '@/modules/event/domain/promoted';
import { summarize } from '@/modules/event/domain/summary';
import {
  isFull,
  WaitlistDecision,
  waitlistToldBefore,
} from '@/modules/event/domain/waitlist';
import { claimMembersOnlyEvent } from '@/modules/premium/repositories/members-only-claim';
import {
  RatingSummary,
  summarizeTotals,
} from '@/modules/rating/domain/rating-summary';
import {
  isSuperadmin,
  SUPERADMIN_ACCOUNT_SELECT,
} from '@/shared/auth/domain/superadmin';
import { Config } from '@/shared/config/config.service';
import { createImage, deleteImage } from '@/shared/image/image-records';
import { NewImage } from '@/shared/image/uploaded-image';
import { requestMessageFor } from '@/shared/request-message/request-message';
import { Injectable } from '@nestjs/common';
import { notBlockedInGroupWhere } from './blocked-group-where';
import { cancelHiddenEvents, cancelPublishedEvents } from './cancel-events';
import { buildGroupEventsWhere } from './group-events-where';
import { buildMyEventsWhere } from './my-events-where';
import { buildNextEventsWhere } from './next-events-where';
import { buildPublicEventsWhere } from './public-events-where';

/** The new event's id, or why nothing was written. */
export type CreateEventResult =
  | { ok: true; id: string }
  | {
      ok: false;
      refusal: 'GROUP_INACTIVE' | 'PLUS_REQUIRED' | 'CREDIT_SOURCE_CHANGED';
    };

/**
 * Clears the waitlist's `notifiedAt` once the event is full again (PO-08,
 * review #550), in the transaction that took the last place or lowered the
 * maximum: the place they were told of is gone, so the next freed one is
 * news to all of them again. While the announced place stays free nothing
 * changes, so places freed one by one tell each of them once. Only when the place
 * went back to someone who left it in the last 12 hours (`isTakenBack`, QA-A023) do
 * those told in those hours stay marked: leaving and joining back over and over
 * doesn't send the waitlist the same news again. A place taken by anyone else
 * rearms everyone, so the next freed one is news again (review #696, QA-A205).
 */
async function rearmWaitlistWhenFull(
  tx: Prisma.TransactionClient,
  eventId: string,
  now: Date = new Date(),
  isTakenBack = false,
): Promise<void> {
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: { maxParticipants: true, offAppCount: true },
  });
  if (!event) return;
  const approvedCount = await tx.participation.count({
    where: { eventId, status: 'approved' },
  });
  // the people off the app (#556) take places like the approved
  if (
    !isFull(
      { approvedCount, offAppCount: event.offAppCount },
      event.maxParticipants,
    )
  ) {
    return;
  }
  await tx.eventWaitlist.updateMany({
    where: isTakenBack
      ? { eventId, notifiedAt: { lt: waitlistToldBefore(now) } }
      : { eventId, notifiedAt: { not: null } },
    data: { notifiedAt: null },
  });
}

/**
 * Whether the user is an active member of the group, with their membership
 * row locked until the transaction ends (#266): leaving deletes that row, so
 * it waits, or this waits for it and finds nothing.
 */
async function membershipStatusLocked(
  tx: Prisma.TransactionClient,
  groupId: string,
  userId: string,
): Promise<{ status: string; role: string } | null> {
  const rows = await tx.$queryRaw<{ status: string; role: string }[]>`
    SELECT "status"::text AS "status", "role"::text AS "role" FROM "group_member"
    WHERE "groupId" = ${groupId} AND "userId" = ${userId} FOR SHARE`;
  return rows[0] ?? null;
}

// What the list and the detail both show of an event (and the profile's event cards, #178).
export const publicEventInclude = {
  activity: { include: { category: true } },
  locality: true,
  organizer: { select: { id: true, name: true, nickname: true } },
  group: { select: { id: true, name: true } },
  _count: {
    select: { participations: { where: { status: 'approved' } } },
  },
} satisfies Prisma.EventInclude;

/** Where a user stands in a group (`findGroupStanding`, #63). */
export type GroupStanding = 'admin' | 'member' | 'blocked' | null;

export type PublicEventRow = Prisma.EventGetPayload<{
  include: typeof publicEventInclude;
}>;

const messageSelect = {
  id: true,
  subject: true,
  body: true,
  createdAt: true,
  sender: { select: { id: true, name: true, nickname: true } },
} satisfies Prisma.EventMessageSelect;

/**
 * An event as the cards show it. `premiumEnabled` (`PREMIUM_ENABLED`, #354) is the one gate of
 * topping in what people see: off, no event is topped – no „Topováno“, nothing goes first
 * (`promotedFirst`, `withPromoted` only move `isPromoted` ones) – while `promotedUntil` stays
 * in the data and counts again once it is switched back on.
 */
export const toPublicEvent = (
  event: PublicEventRow,
  now: Date,
  premiumEnabled: boolean,
): PublicEvent => ({
  id: event.id,
  title: event.title,
  summary: summarize(event.description),
  distanceKm: null,
  startsAt: event.startsAt,
  endsAt: event.endsAt,
  address: event.address,
  lat: event.lat,
  lng: event.lng,
  activity: {
    id: event.activity.id,
    slug: event.activity.slug,
    name: event.activity.name,
    keywords: event.activity.keywords,
    category: {
      id: event.activity.category.id,
      slug: event.activity.category.slug,
      name: event.activity.category.name,
      icon: event.activity.category.icon,
    },
  },
  locality: {
    id: event.locality.id,
    slug: event.locality.slug,
    name: event.locality.name,
  },
  organizer: event.organizer,
  group: event.group,
  minParticipants: event.minParticipants,
  maxParticipants: event.maxParticipants,
  approvalMode: event.approvalMode,
  capacity: computeCapacity(event, event._count.participations),
  isPromoted: premiumEnabled && isPromotedAt(event, now),
  imageKey: event.imageKey,
  membersOnly: event.visibility === 'members',
  isPrivate: event.visibility === 'private',
});

/**
 * The user's own rating of a past event (#367): the stars while it stands; deleted by moderation,
 * no stars and the flag – it can only be restored, not given again (RATING_DELETED).
 */
const myRating = (
  rating: { eventStars: number; deletedAt: Date | null } | undefined,
): Pick<MyEvent, 'myEventStars' | 'myRatingDeleted'> => ({
  myEventStars: rating && !rating.deletedAt ? rating.eventStars : null,
  myRatingDeleted: Boolean(rating?.deletedAt),
});

/** The event's running promotions for `placementOf`, the last to end first. */
const runningPromotions = (
  now: Date,
): {
  where: Prisma.EventPromotionWhereInput;
  select: { endsAt: true; notifiedCount: true };
  orderBy: { endsAt: 'desc' };
  take: number;
} => ({
  where: { refundedAt: null, startsAt: { lte: now }, endsAt: { gt: now } },
  select: { endsAt: true, notifiedCount: true },
  orderBy: { endsAt: 'desc' },
  take: 1,
});

/**
 * Every write that decides on the places of an event or changes them locks the
 * event's row before it reads what it decides on; for a group's event the
 * membership is locked before the event. Why, and what a new write must do:
 * docs/adr/0001-zamek-akce.md.
 */
@Injectable()
export class EventRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: Config,
  ) {}

  /**
   * Public upcoming events, soonest first, at most `limit`; with `after` only
   * those behind that place in this order (#374).
   */
  async findPublicEvents(query: {
    filters: PublicEventFilters;
    now: Date;
    limit: number;
    after?: EventCursor;
  }): Promise<PublicEvent[]> {
    // soonest first; Proběhlé newest first (#61)
    const order = query.filters.past ? 'desc' : 'asc';
    const where = buildPublicEventsWhere(query.filters, query.now);
    // off, nothing is topped (`toPublicEvent`), so there is nothing to look for
    const isPromoting =
      this.config.premiumEnabled && isPromotingList(query.filters);
    const { after } = query;
    const next = order === 'asc' ? 'gt' : 'lt';
    const later: Prisma.EventWhereInput | undefined = after && {
      OR: [
        { startsAt: { [next]: after.startsAt } },
        { startsAt: after.startsAt, id: { [next]: after.id } },
      ],
    };
    // A later page behind the topped ones: every event in its place, a topped one too, as an
    // ordinary one (QA-A080) — one topped between two pages would otherwise be on none. One the
    // first page showed on top comes again here; the list keeps it once (`useEvents`).
    const isPastPromoted = Boolean(after && !after.isPromoted);
    // A page still among the topped ones: they have a query of their own, so this one leaves
    // them out and starts the ordinary ones from the beginning.
    const rest: Prisma.EventWhereInput[] = !later
      ? []
      : !isPromoting || isPastPromoted
        ? [later]
        : [
            {
              OR: [
                { promotedUntil: null },
                { promotedUntil: { lte: query.now } },
              ],
            },
          ];
    const [events, promoted] = await Promise.all([
      this.prisma.event.findMany({
        where: later ? { AND: [where, ...rest] } : where,
        include: publicEventInclude,
        // id breaks ties so the cut-off at `limit` is stable
        orderBy: [{ startsAt: order }, { id: order }],
        take: query.limit,
      }),
      // topped events go first (#69), also those the limit would cut off; only in a list with a
      // place, never in Proběhlé
      !isPromoting || isPastPromoted
        ? []
        : this.prisma.event.findMany({
            where: {
              AND: [
                where,
                { promotedUntil: { gt: query.now } },
                ...(later ? [later] : []),
              ],
            },
            include: publicEventInclude,
            orderBy: [{ startsAt: order }, { id: order }],
            take: query.limit,
          }),
    ]);
    const toEvent = (event: PublicEventRow): PublicEvent => {
      const shown = toPublicEvent(event, query.now, this.config.premiumEnabled);
      return isPromoting && isPastPromoted
        ? { ...shown, isPromoted: false }
        : shown;
    };
    return withPromoted(
      events.map(toEvent),
      promoted.map(toEvent),
      query.limit,
      isPromoting,
    );
  }

  /**
   * The viewer's own place or request in each of the given events (QA-06), in
   * one query for the whole page: event id → `approved` or `pending`. An event
   * without one isn't there.
   */
  async findViewerParticipations(
    eventIds: string[],
    userId: string,
  ): Promise<Map<string, 'approved' | 'pending'>> {
    if (eventIds.length === 0) return new Map();
    const rows = await this.prisma.participation.findMany({
      where: {
        eventId: { in: eventIds },
        userId,
        status: { in: ['approved', 'pending'] },
      },
      select: { eventId: true, status: true },
    });
    return new Map(
      rows.map((row) => [row.eventId, row.status as 'approved' | 'pending']),
    );
  }

  /**
   * The average rating of each event (its `eventStars`) for the past cards of
   * Proběhlé (#61), without ratings a superadmin deleted. An event nobody
   * rated isn't there.
   */
  async eventRatings(eventIds: string[]): Promise<Map<string, RatingSummary>> {
    if (eventIds.length === 0) return new Map();
    const rows = await this.prisma.rating.groupBy({
      by: ['eventId'],
      where: { eventId: { in: eventIds }, deletedAt: null },
      _sum: { eventStars: true },
      _count: { _all: true },
    });
    return new Map(
      rows.map((row) => [
        row.eventId,
        summarizeTotals(row._sum.eventStars ?? 0, row._count._all),
      ]),
    );
  }

  /**
   * Interest in the public events matching the filters (#156): people with a
   * place plus requests waiting for the organizer, per event id, counted by
   * the database in one query. An event nobody is interested in isn't there.
   */
  async countInterest(
    filters: PublicEventFilters,
    now: Date,
  ): Promise<Map<string, number>> {
    const counts = await this.prisma.participation.groupBy({
      by: ['eventId'],
      where: {
        status: { in: INTEREST_STATUSES },
        event: buildPublicEventsWhere(filters, now),
      },
      _count: { _all: true },
    });
    return new Map(counts.map((row) => [row.eventId, row._count._all]));
  }

  /**
   * A tab of „Moje akce“ (B-035), soonest first – Proběhlé the latest first –
   * at most `limit`. Besides the user's own participation, the organizer's tab
   * loads the waiting requests to count them.
   */
  async findMyEvents(query: {
    tab: MyEventsTab;
    userId: string;
    now: Date;
    limit: number;
  }): Promise<MyEvent[]> {
    const { tab, userId, now } = query;
    // a group that blocked me shows me none of its events (#63), my history
    // and bookmarks included: their detail is 404 for me
    const where = (when: Prisma.EventWhereInput): Prisma.EventWhereInput => ({
      AND: [
        buildMyEventsWhere(tab, userId, now),
        notBlockedInGroupWhere(userId),
        when,
      ],
    });
    const orderBy = (
      order: Prisma.SortOrder,
    ): Prisma.EventOrderByWithRelationInput[] => [
      { startsAt: order },
      { id: order },
    ];
    const include = {
      ...publicEventInclude,
      participations: {
        where:
          tab === 'organizing'
            ? { OR: [{ userId }, { status: 'pending' as const }] }
            : { userId },
        select: { userId: true, status: true },
      },
      // Přihlášen only: whether I wait for a place (PO-08, #547)
      waitlist: tab === 'attending' && {
        where: { userId },
        select: { userId: true },
      },
      // Proběhlé only (#367): my own rating, a deleted one too – it can't be given again
      ratings: tab === 'past' && {
        where: { userId },
        select: { eventStars: true, deletedAt: true },
      },
      // Pořádám only: until when the event I pay for is promoted
      promotions:
        tab === 'organizing' &&
        this.config.premiumEnabled &&
        runningPromotions(now),
    } satisfies Prisma.EventInclude;
    const take = query.limit;
    // Uložené (#80): what is still ahead the soonest first, then what is over or cancelled the
    // latest first – a cancelled one still to come too, or it would come first in its section
    const events =
      tab === 'saved'
        ? [
            ...(await this.prisma.event.findMany({
              where: where({
                AND: [eventNotOverWhere(now), { status: 'published' }],
              }),
              include,
              orderBy: orderBy('asc'),
              take,
            })),
            ...(await this.prisma.event.findMany({
              where: where({
                OR: [eventOverWhere(now), { status: 'cancelled' }],
              }),
              include,
              orderBy: orderBy('desc'),
              take,
            })),
          ].slice(0, take)
        : await this.prisma.event.findMany({
            where: where({}),
            include,
            orderBy: orderBy(tab === 'past' ? 'desc' : 'asc'),
            take,
          });
    return events.map((event) => {
      const mine = event.participations.find(
        (participation) => participation.userId === userId,
      )?.status;
      return {
        ...toPublicEvent(event, now, this.config.premiumEnabled),
        // the where lets through only these two
        status: event.status === 'cancelled' ? 'cancelled' : 'published',
        myParticipation:
          mine === 'approved' || mine === 'pending' ? mine : null,
        isOnWaitlist: (event.waitlist?.length ?? 0) > 0,
        pendingRequests:
          tab === 'organizing'
            ? event.participations.filter(
                (participation) => participation.status === 'pending',
              ).length
            : null,
        ...myRating(event.ratings?.[0]),
        // a group's other admins see the tag, not the end: it isn't their purchase
        ...(event.promotions && event.organizer.id === userId
          ? placementOf({ ...event, promotions: event.promotions }, now)
          : {}),
      };
    });
  }

  /**
   * A section of a group's page (B-055), at most `limit`: upcoming soonest
   * first, past the latest first.
   */
  async findGroupEvents(query: {
    groupId: string;
    when: GroupEventsWhen;
    includeMembersOnly: boolean;
    now: Date;
    limit: number;
  }): Promise<GroupEvent[]> {
    const { groupId, when, includeMembersOnly, now } = query;
    const order = when === 'upcoming' ? 'asc' : 'desc';
    const events = await this.prisma.event.findMany({
      where: buildGroupEventsWhere(groupId, when, { includeMembersOnly }, now),
      include: publicEventInclude,
      orderBy: [{ startsAt: order }, { id: order }],
      take: query.limit,
    });
    return events.map((event) => ({
      ...toPublicEvent(event, now, this.config.premiumEnabled),
      // the group's events are public or members-only (createEvent)
      visibility: event.visibility === 'members' ? 'members' : 'public',
    }));
  }

  /** How many upcoming members-only events the group has, for someone outside it (QA-A469). */
  async countMembersOnlyUpcoming(groupId: string, now: Date): Promise<number> {
    return this.prisma.event.count({
      where: {
        AND: [
          { groupId, status: 'published', visibility: 'members' },
          eventNotOverWhere(now),
        ],
      },
    });
  }

  /**
   * Any event by id, whatever its status and visibility; who may see it is
   * the service's call.
   */
  async findEventDetail(id: string, now: Date): Promise<EventDetail | null> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: publicEventInclude,
    });
    if (!event) return null;
    return {
      ...toPublicEvent(event, now, this.config.premiumEnabled),
      description: event.description,
      approvalMode: event.approvalMode,
      emailOnJoin: event.emailOnJoin,
      visibility: event.visibility,
      status: event.status,
      cancelReason: event.cancelReason,
      priceCzk: event.priceCzk,
      level: event.level,
      whatToBring: event.whatToBring,
      updatedAt: event.updatedAt,
    };
  }

  /**
   * Until when the event is topped and promoted, for who manages it (the caller checks who asks).
   * Nothing runs with the paid plan off.
   */
  async findPlacement(id: string, now: Date): Promise<EventPlacement | null> {
    if (!this.config.premiumEnabled) return null;
    const event = await this.prisma.event.findUnique({
      where: { id },
      select: {
        status: true,
        startsAt: true,
        promotedUntil: true,
        promotions: runningPromotions(now),
      },
    });
    return event && placementOf(event, now);
  }

  /** Approved participants in the order they got their place. */
  async findApprovedParticipants(eventId: string): Promise<EventParticipant[]> {
    const participations = await this.prisma.participation.findMany({
      where: { eventId, status: 'approved' },
      select: { user: { select: { id: true, name: true, nickname: true } } },
      orderBy: [{ approvedAt: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
    });
    return participations.map((participation) => participation.user);
  }

  /**
   * Requests waiting for the organizer (#53), oldest first. A request after
   * a withdrawal reuses the row, so its last change is when it was sent.
   */
  async findPendingRequests(eventId: string): Promise<EventRequest[]> {
    const participations = await this.prisma.participation.findMany({
      where: { eventId, status: 'pending' },
      select: {
        updatedAt: true,
        message: true,
        user: { select: { id: true, name: true, nickname: true } },
      },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
    });
    return participations.map(({ user, updatedAt, message }) => ({
      ...user,
      requestedAt: updatedAt,
      message,
    }));
  }

  /** Whether the activity and the locality an event refers to exist. */
  async catalogRefsExist(
    activityId: string,
    localityId: string,
  ): Promise<{ activity: boolean; locality: boolean }> {
    const [activity, locality] = await Promise.all([
      this.prisma.activity.count({ where: { id: activityId } }),
      this.prisma.locality.count({ where: { id: localityId } }),
    ]);
    return { activity: activity > 0, locality: locality > 0 };
  }

  /**
   * What creating an event of the group needs to know (B-055): its activity,
   * whether it is active and the user's role in it while their membership is
   * active. Null for no such group.
   */
  async findGroupForEvent(
    groupId: string,
    userId: string,
  ): Promise<{
    activityId: string;
    status: 'active' | 'inactive' | 'hidden';
    role: 'admin' | 'member' | null;
  } | null> {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: {
        activityId: true,
        status: true,
        members: {
          where: { userId, status: 'active' },
          select: { role: true },
        },
      },
    });
    if (!group) return null;
    return {
      activityId: group.activityId,
      status: group.status,
      role: group.members[0]?.role ?? null,
    };
  }

  /** A new published event of a person or a group (B-021, B-055); returns its id. */
  /**
   * A group's event is written under a row lock on the group (review #264):
   * deactivating updates that row, so the two can't overlap. Created first,
   * the event is there when the deactivation cancels the group's events;
   * deactivated first, nothing is written.
   *
   * With the paid plan on, a members-only event needs Plus or one of the starter ones, counted
   * in this transaction (`claimMembersOnlyEvent`), so two tabs can't go over the limit. After
   * the group's check: a refused event uses up nothing.
   */
  async createEvent(
    event: NewEvent,
    organizerUserId: string,
    now: Date,
    requirePlusForMembersOnly = false,
  ): Promise<CreateEventResult> {
    return this.prisma.$transaction(async (tx) => {
      const checkCredit =
        event.visibility === 'members' && this.config.premiumEnabled;
      if (checkCredit) {
        // Follow account deletion (ADR 0002). NO KEY UPDATE keeps foreign-key checks free.
        await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${organizerUserId} FOR NO KEY UPDATE`;
      }
      if (event.groupId) {
        await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${event.groupId} FOR UPDATE`;
        const group = await tx.group.findUnique({
          where: { id: event.groupId },
          select: { status: true },
        });
        if (group?.status !== 'active') {
          return { ok: false, refusal: 'GROUP_INACTIVE' };
        }
      }
      if (
        checkCredit &&
        !(await claimMembersOnlyEvent(
          tx,
          organizerUserId,
          now,
          requirePlusForMembersOnly,
        ))
      ) {
        return {
          ok: false,
          refusal: requirePlusForMembersOnly
            ? 'CREDIT_SOURCE_CHANGED'
            : 'PLUS_REQUIRED',
        };
      }
      const created = await tx.event.create({
        data: { ...event, organizerUserId },
        select: { id: true },
      });
      return { ok: true, id: created.id };
    });
  }

  /**
   * The organizer's events that have not started yet and could still be
   * cancelled (#64): published ones, the ones that tell their participants,
   * and the ones the superadmin deactivated, which nobody sees.
   */
  async findUpcomingOrganized(
    organizerId: string,
    now: Date,
  ): Promise<{ id: string; status: 'published' | 'hidden' }[]> {
    const events = await this.prisma.event.findMany({
      where: {
        organizerUserId: organizerId,
        status: { in: ['published', 'hidden'] },
        startsAt: { gt: now },
      },
      select: { id: true, status: true },
      orderBy: { startsAt: 'asc' },
    });
    return events.map(({ id, status }) => ({
      id,
      status: status === 'hidden' ? 'hidden' : 'published',
    }));
  }

  /**
   * Cancels a deactivated event that hasn't started (#64): a superadmin
   * restoring it later would publish an event of a deleted account.
   */
  async cancelHiddenEvent(
    id: string,
    reason: string,
    now: Date,
  ): Promise<boolean> {
    const ids = await cancelHiddenEvents(this.prisma, { id }, reason, now);
    return ids.length === 1;
  }

  /**
   * Cancels the event (B-028): it is never deleted, only marked, with the
   * reason the participants see. Conditional on it still being published and
   * ahead, so of two cancels at once only one writes; false when none did.
   * Cancelling ends the event's topping and promotion in the same transaction: either all happen
   * or none. What the organizer gets back is decided in `premium/repositories/topping-refund`.
   */
  async cancelEvent(id: string, reason: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const ids = await cancelPublishedEvents(tx, { id }, reason, now);
      return ids.length === 1;
    });
  }

  /**
   * Whether the user acts as the superadmin (#308): by the same rule as
   * `AdminGuard` (review #380), so a blocked admin sees no deactivated event.
   */
  async isAdmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SUPERADMIN_ACCOUNT_SELECT,
    });
    return isSuperadmin(user);
  }

  /**
   * Why the superadmin deactivated the event (#308, review #380): the reason
   * of its latest deactivation that is not reverted; null without one.
   */
  /** Whether the people of this past event already heard of a next one (QA-A062, review #735). */
  async hasNotifiedPast(eventId: string): Promise<boolean> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { pastNotifiedAt: true },
    });
    return Boolean(event?.pastNotifiedAt);
  }

  /**
   * Marks that the people of this past event hear of a next one; false when that already
   * happened, so two events at once never both send it (QA-A062, review #735).
   */
  async claimPastNotify(eventId: string, now: Date): Promise<boolean> {
    const { count } = await this.prisma.event.updateMany({
      where: { id: eventId, pastNotifiedAt: null },
      data: { pastNotifiedAt: now },
    });
    return count === 1;
  }

  async findHideReason(eventId: string): Promise<string | null> {
    const action = await this.prisma.moderationAction.findFirst({
      where: {
        type: 'hide_event',
        targetType: 'event',
        targetId: eventId,
        revertedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: { reason: true },
    });
    return action?.reason ?? null;
  }

  /** Whether the user saved the event for later (PO-07, #546). */
  async isEventSaved(eventId: string, userId: string): Promise<boolean> {
    const saved = await this.prisma.savedEvent.findUnique({
      where: { userId_eventId: { userId, eventId } },
      select: { createdAt: true },
    });
    return saved !== null;
  }

  /**
   * Saves the event for the user; saving it again changes nothing (PUT, #546).
   * ON CONFLICT DO NOTHING, so two clicks at once don't clash on the key.
   */
  async saveEvent(eventId: string, userId: string): Promise<void> {
    await this.prisma.savedEvent.createMany({
      data: [{ userId, eventId }],
      skipDuplicates: true,
    });
  }

  /**
   * The ids of every event the user saved (#80): the cards light their bookmark from them, so
   * no list has to carry it. Ids only – what the user may still open the lists decide.
   */
  async findSavedEventIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.savedEvent.findMany({
      where: { userId },
      select: { eventId: true },
    });
    return rows.map(({ eventId }) => eventId);
  }

  /** Forgets the saved event; one that wasn't saved is fine too (DELETE, #546). */
  async unsaveEvent(eventId: string, userId: string): Promise<void> {
    await this.prisma.savedEvent.deleteMany({ where: { userId, eventId } });
  }

  async findParticipationStatus(
    eventId: string,
    userId: string,
  ): Promise<ParticipationStatus | null> {
    const participation = await this.prisma.participation.findUnique({
      where: { eventId_userId: { eventId, userId } },
      select: { status: true },
    });
    return participation?.status ?? null;
  }

  /**
   * Joins under a row lock on the event (B-031): a second join of the same
   * event waits until the first has committed, so two people can't both take
   * the last place. `decide` gets the state read under the lock. Null when
   * the event doesn't exist.
   *
   * A members-only event checks the membership inside the transaction too,
   * with its row locked (`FOR SHARE`) before the event (#266). Leaving the
   * group deletes that row and then locks the events, in the same order, so
   * the two can't deadlock and can't overlap: a join waiting for a leave
   * finds no membership; a leave waiting for a join then sees the new place
   * and withdraws it. The detail checked before is only the fast answer.
   */
  async join(
    eventId: string,
    userId: string,
    message: string | null,
    decide: (state: JoinState) => JoinDecision,
  ): Promise<JoinDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      const state = await readJoinStateLocked(tx, eventId, userId);
      if (!state) return null;
      const decision = decide(state);
      if (!decision.ok) return decision;

      const now = new Date();
      const approvedAt = decision.status === 'approved' ? now : null;
      // back on a place they left in the last 12 hours (QA-A023, review #696)
      const before = await tx.participation.findUnique({
        where: { eventId_userId: { eventId, userId } },
        select: { status: true, updatedAt: true },
      });
      const isTakenBack =
        before?.status === 'withdrawn' &&
        before.updatedAt >= waitlistToldBefore(now);
      // the message goes only with a request (#175); a new request replaces
      // the one of a withdrawn request
      const data = {
        status: decision.status,
        approvedAt,
        message: requestMessageFor(decision.status, message),
      };
      // one row per user and event: coming back after withdrawing reuses it
      await tx.participation.upsert({
        where: { eventId_userId: { eventId, userId } },
        create: { eventId, userId, ...data },
        update: data,
      });
      // a place or a request ends the waiting (PO-08, #547)
      await tx.eventWaitlist.deleteMany({ where: { eventId, userId } });
      // the last place taken: the others wait for the next one (review #550)
      if (decision.status === 'approved') {
        await rearmWaitlistWhenFull(tx, eventId, now, isTakenBack);
      }
      return decision;
    });
  }

  /**
   * Puts the user on the event's waitlist (PO-08, #547) under the same locks
   * as joining, so `decide` sees what a join would: the event can't stop
   * being full, or the user join, between the decision and the write. Waiting
   * again changes nothing. Null when the event doesn't exist.
   */
  async joinWaitlist(
    eventId: string,
    userId: string,
    decide: (state: JoinState) => WaitlistDecision,
  ): Promise<WaitlistDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      const state = await readJoinStateLocked(tx, eventId, userId);
      if (!state) return null;
      const decision = decide(state);
      if (!decision.ok) return decision;
      await tx.eventWaitlist.upsert({
        where: { eventId_userId: { eventId, userId } },
        create: { eventId, userId },
        update: {},
      });
      return decision;
    });
  }

  /** Takes the user off the event's waitlist (PO-08); nothing when they aren't on it. */
  async leaveWaitlist(eventId: string, userId: string): Promise<void> {
    await this.prisma.eventWaitlist.deleteMany({ where: { eventId, userId } });
  }

  /** Whether the user waits for a place on the event (PO-08). */
  async isOnWaitlist(eventId: string, userId: string): Promise<boolean> {
    const entry = await this.prisma.eventWaitlist.findUnique({
      where: { eventId_userId: { eventId, userId } },
      select: { eventId: true },
    });
    return entry !== null;
  }

  /** Leaves an event or withdraws a request; the place is free again. */
  async leave(
    eventId: string,
    userId: string,
    decide: (state: {
      startsAt: Date;
      existingStatus: ParticipationStatus | null;
    }) => { ok: true } | { ok: false; refusal: ParticipationRefusal },
  ): Promise<
    { ok: true } | { ok: false; refusal: ParticipationRefusal } | null
  > {
    return this.prisma.$transaction(async (tx) => {
      // the same lock as joining and deciding requests: a withdrawal and the
      // organizer's approval of the same request can't overlap (#53)
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({
        where: { id: eventId },
        select: { startsAt: true },
      });
      if (!event) return null;
      const existing = await tx.participation.findUnique({
        where: { eventId_userId: { eventId, userId } },
        select: { status: true },
      });
      const decision = decide({
        startsAt: event.startsAt,
        existingStatus: existing?.status ?? null,
      });
      if (!decision.ok) return decision;
      await tx.participation.update({
        where: { eventId_userId: { eventId, userId } },
        data: { status: 'withdrawn', approvedAt: null },
      });
      if (existing?.status === 'pending') {
        // a withdrawn request no longer lights the organizer's bell (QA-A256); read, not
        // deleted: the row still tells a request sent again that they heard of it (QA-A166)
        await tx.notification.updateMany({
          where: {
            type: 'request_received',
            targetType: 'event',
            targetId: eventId,
            actorId: userId,
            readAt: null,
          },
          data: { readAt: new Date() },
        });
      }
      return decision;
    });
  }

  /**
   * Removes a participant (#60) under the same row lock as joining and leaving,
   * so the freed place is counted once. Null when the event doesn't exist.
   */
  async removeParticipant(
    eventId: string,
    userId: string,
    decide: (state: {
      eventStatus: JoinState['eventStatus'];
      startsAt: Date;
      existingStatus: ParticipationStatus | null;
    }) => RemovalDecision,
  ): Promise<RemovalDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({
        where: { id: eventId },
        select: { status: true, startsAt: true },
      });
      if (!event) return null;
      const existing = await tx.participation.findUnique({
        where: { eventId_userId: { eventId, userId } },
        select: { status: true },
      });
      const decision = decide({
        eventStatus: event.status,
        startsAt: event.startsAt,
        existingStatus: existing?.status ?? null,
      });
      if (!decision.ok) return decision;
      await tx.participation.update({
        where: { eventId_userId: { eventId, userId } },
        data: { status: 'removed', approvedAt: null },
      });
      return decision;
    });
  }

  /**
   * Approves or rejects requests under the same row lock as joining (#53):
   * the approved count `decide` sees can't grow before the write, so two
   * approvals can't both take the last place. All the requests or none.
   * Null when the event doesn't exist.
   */
  async decideRequests(
    eventId: string,
    userIds: string[],
    outcome: 'approved' | 'rejected',
    decide: (
      state: RequestsState,
    ) => { ok: true } | { ok: false; refusal: ParticipationRefusal },
    now: Date,
  ): Promise<
    { ok: true } | { ok: false; refusal: ParticipationRefusal } | null
  > {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({
        where: { id: eventId },
        select: {
          status: true,
          startsAt: true,
          maxParticipants: true,
          offAppCount: true,
        },
      });
      if (!event) return null;
      const [participations, approvedCount] = await Promise.all([
        tx.participation.findMany({
          where: { eventId, userId: { in: userIds } },
          select: { userId: true, status: true },
        }),
        tx.participation.count({ where: { eventId, status: 'approved' } }),
      ]);
      const statusOf = new Map(
        participations.map((participation) => [
          participation.userId,
          participation.status,
        ]),
      );
      const decision = decide({
        eventStatus: event.status,
        startsAt: event.startsAt,
        maxParticipants: event.maxParticipants,
        approvedCount,
        offAppCount: event.offAppCount,
        requestStatuses: userIds.map((userId) => statusOf.get(userId) ?? null),
      });
      if (!decision.ok) return decision;
      await tx.participation.updateMany({
        where: { eventId, userId: { in: userIds }, status: 'pending' },
        data: {
          status: outcome,
          approvedAt: outcome === 'approved' ? now : null,
        },
      });
      // approved into the last place: the waitlist waits for the next one (review #550)
      if (outcome === 'approved') await rearmWaitlistWhenFull(tx, eventId);
      return decision;
    });
  }

  /**
   * Changes the event under the same row lock as joining (#41): the state
   * `decide` sees can't change before the write, so the maximum is never
   * lowered below the people who have a place, and a cancel that came first
   * is seen. Writes what `decide` says; null when the event doesn't exist.
   */
  async updateEvent(
    id: string,
    decide: (state: UpdateState) => UpdateDecision,
  ): Promise<UpdateDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${id} FOR UPDATE`;
      const event = await tx.event.findUnique({
        where: { id },
        select: {
          status: true,
          startsAt: true,
          endsAt: true,
          minParticipants: true,
          maxParticipants: true,
          offAppCount: true,
          updatedAt: true,
        },
      });
      if (!event) return null;
      const approvedCount = await tx.participation.count({
        where: { eventId: id, status: 'approved' },
      });
      const decision = decide({ ...event, approvedCount });
      if (!decision.ok) return decision;
      await tx.event.update({ where: { id }, data: decision.data });
      // a lower maximum or more people off the app (#556) can fill the event:
      // the waitlist waits for the next place (review #550)
      if (
        decision.data.maxParticipants !== undefined ||
        decision.data.offAppCount !== undefined
      ) {
        await rearmWaitlistWhenFull(tx, id);
      }
      return decision;
    });
  }

  /**
   * Sets the event's own image (#77), or with `null` removes it; the previous
   * one is deleted, so a replaced image leaves nothing behind. `refuse` is
   * asked under the event's lock, as an edit is: a cancelled or started event
   * keeps its image. Null when there is no such event.
   */
  async replaceImage(
    id: string,
    image: NewImage | null,
    refuse: (
      state: Pick<UpdateState, 'status' | 'startsAt'>,
    ) => UpdateRefusal | null,
  ): Promise<{ ok: true } | { ok: false; refusal: UpdateRefusal } | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${id} FOR UPDATE`;
      const event = await tx.event.findUnique({
        where: { id },
        select: { status: true, startsAt: true, imageKey: true },
      });
      if (!event) return null;
      const refusal = refuse(event);
      if (refusal) return { ok: false, refusal };
      const imageKey = image ? await createImage(tx, image) : null;
      await tx.event.update({ where: { id }, data: { imageKey } });
      if (event.imageKey) await deleteImage(tx, event.imageKey);
      return { ok: true };
    });
  }

  /** The event's messages to its participants, newest first, at most `limit` (#176). */
  async findMessages(eventId: string, limit: number): Promise<EventMessage[]> {
    return this.prisma.eventMessage.findMany({
      where: { eventId },
      select: messageSelect,
      // id breaks ties of two in the same millisecond
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }

  /** How many messages the event has in all (the count in the section's heading). */
  async countMessages(eventId: string): Promise<number> {
    return this.prisma.eventMessage.count({ where: { eventId } });
  }

  /** How many messages the event has sent since `since` (the daily limit). */
  async countMessagesSince(eventId: string, since: Date): Promise<number> {
    return this.prisma.eventMessage.count({
      where: { eventId, createdAt: { gte: since } },
    });
  }

  /**
   * Writes the message under a row lock on the event, like joining: a cancel
   * or another message at the same moment waits, so `decide` sees the state
   * that holds when it is written and the daily limit can't be overrun by two
   * clicks at once. Null when the event is gone.
   */
  async createMessage(
    eventId: string,
    senderId: string,
    input: MessageInput,
    since: Date,
    decide: (state: {
      eventStatus: 'published' | 'cancelled' | 'hidden' | 'deleted';
      sentToday: number;
    }) => { ok: true } | { ok: false; refusal: MessageRefusal },
  ): Promise<
    | { ok: true; message: EventMessage }
    | { ok: false; refusal: MessageRefusal }
    | null
  > {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
      const [event, sentToday] = await Promise.all([
        tx.event.findUnique({
          where: { id: eventId },
          select: { status: true },
        }),
        tx.eventMessage.count({
          where: { eventId, createdAt: { gte: since } },
        }),
      ]);
      if (!event) return null;
      const decision = decide({ eventStatus: event.status, sentToday });
      if (!decision.ok) return decision;
      const message = await tx.eventMessage.create({
        data: { eventId, senderId, ...input },
        select: messageSelect,
      });
      return { ok: true, message };
    });
  }

  /** Whether the group exists at all, for its events' 404 like its detail's (QA-A067). */
  async groupExists(groupId: string): Promise<boolean> {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true },
    });
    return group !== null;
  }

  /**
   * Where the user stands in the group: their role while the membership is
   * active, `blocked` when an admin blocked them (#63) — they see none of
   * the group's events — and null for a pending or no membership.
   */
  async findGroupStanding(
    groupId: string,
    userId: string,
  ): Promise<GroupStanding> {
    const member = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { role: true, status: true },
    });
    if (member?.status === 'blocked') return 'blocked';
    return member?.status === 'active' ? member.role : null;
  }

  /**
   * The upcoming events „Příště“ picks from (#548, `pickNextEvent`), soonest
   * first: one query for every attended event at once, so Moje's Proběhlé
   * has no query per card. `limit` only bounds it.
   */
  async findNextEventCandidates(query: {
    sources: NextEventSource[];
    viewerId: string;
    now: Date;
    limit: number;
  }): Promise<NextEventCandidate[]> {
    const { sources, viewerId, now } = query;
    return this.prisma.event.findMany({
      where: buildNextEventsWhere(sources, viewerId, now),
      select: {
        id: true,
        title: true,
        startsAt: true,
        activityId: true,
        organizerUserId: true,
        groupId: true,
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: query.limit,
    });
  }
}

/**
 * What joining and waiting decide on (B-031, PO-08), read inside the caller's
 * transaction with the event's row locked. Any group's event checks the
 * membership with its row locked (`FOR SHARE`) before the event (#266): a
 * members-only one needs an active membership, and none takes someone the
 * group blocked (#63) — a block at the same moment either waits for the join
 * and then withdraws it, or is seen here. See `EventRepository.join`. Null
 * when the event doesn't exist. The lock order: docs/adr/0001-zamek-akce.md.
 */
async function readJoinStateLocked(
  tx: Prisma.TransactionClient,
  eventId: string,
  userId: string,
): Promise<JoinState | null> {
  // visibility and group don't change once the event exists (B-028)
  const target = await tx.event.findUnique({
    where: { id: eventId },
    select: { visibility: true, groupId: true, organizerUserId: true },
  });
  if (!target) return null;
  const member =
    target.groupId && target.organizerUserId !== userId
      ? await membershipStatusLocked(tx, target.groupId, userId)
      : null;
  const membership = member?.status ?? null;
  const isGroupAdmin = membership === 'active' && member?.role === 'admin';
  const isOutsideGroup =
    membership === 'blocked' ||
    (target.visibility === 'members' &&
      target.groupId !== null &&
      target.organizerUserId !== userId &&
      membership !== 'active');
  await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: {
      status: true,
      startsAt: true,
      approvalMode: true,
      maxParticipants: true,
      offAppCount: true,
      organizerUserId: true,
    },
  });
  if (!event) return null;
  const [existing, approvedCount] = await Promise.all([
    tx.participation.findUnique({
      where: { eventId_userId: { eventId, userId } },
      select: { status: true },
    }),
    tx.participation.count({ where: { eventId, status: 'approved' } }),
  ]);
  return {
    eventStatus: event.status,
    startsAt: event.startsAt,
    approvalMode: event.approvalMode,
    maxParticipants: event.maxParticipants,
    isOrganizer: event.organizerUserId === userId,
    isGroupAdmin,
    isOutsideGroup,
    existingStatus: existing?.status ?? null,
    approvedCount,
    // the people off the app take places too (#556): full is full for the waitlist as well
    offAppCount: event.offAppCount,
  };
}
